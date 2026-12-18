// The planner's own monthly plan: what the page shows and the clients to plan from.
const tourProgramRepository = require("../repositories/tourProgram.repository");
const tourPlanData = require("../repositories/tourPlanData.repository");
const extras = require("../repositories/tourProgramExtras.repository");
const changeRepository = require("../repositories/tourChangeRequest.repository");
const { requireCompanyId } = require("./companyContext");
const { tourContext, plannableDayTypes } = require("./tourContext");
const { loadOne } = require("./tourProgramLoad");
const { plannedDatesOf } = require("./tourProgramBuild");
const { toClient, toHistory, centresMap } = require("./dto/tourProgram.dto");
const { toPlanClient } = require("./tourCoverage");
const { toChangeRequests } = require("./tourChangeDto");
const { monthOf, addMonths, firstOf } = require("./tourCalendar");
const { forbidden } = require("./tourErrors");
const { MAX_MANAGER_LEVELS } = require("../constants/tourRules");

// The company context and the planner's own people row (Managers and Employees plan).
async function plannerContext(user) {
  const companyId = requireCompanyId(user);
  const ctx = await tourContext(companyId);
  const [person] = await tourPlanData.people(companyId, { userIds: [user.id] });
  if (!person) throw forbidden("Only managers and employees plan their month.");
  return { ctx, person };
}

function monthOrNext(ctx, month) {
  return month || addMonths(monthOf(ctx.today), 1);
}

const ownerView = (user) => ({ id: user.id, isOwner: true, mayReview: false });

async function ownProgram(ctx, person, user, month) {
  return loadOne(ctx, month, person, ownerView(user));
}

async function changeRequestsOf(ctx, programId, viewerId, mayDecide = () => false) {
  if (!programId) return [];
  const rows = await changeRepository.list(ctx.companyId, { programId });
  return toChangeRequests(ctx.companyId, rows, { viewerId, today: ctx.today, mayDecide });
}

async function historyOf(ctx, userId, month) {
  return toHistory(await extras.eventsFor(ctx.companyId, userId, firstOf(month)));
}

async function getMine(user, query = {}) {
  const { ctx, person } = await plannerContext(user);
  const month = monthOrNext(ctx, query.month);
  const program = await ownProgram(ctx, person, user, month);
  const [jointOptions, changeRequests, history] = await Promise.all([
    tourPlanData.managerChain(ctx.companyId, user.id, MAX_MANAGER_LEVELS),
    changeRequestsOf(ctx, program.id, user.id),
    historyOf(ctx, user.id, month),
  ]);
  return {
    program,
    rules: ctx.rules,
    dayTypes: plannableDayTypes(ctx),
    jointOptions,
    changeRequests,
    history,
  };
}

function areasOf(clients, plannedDates, centres, names) {
  const byArea = new Map();
  clients.filter((c) => c.areaId).forEach((c) => {
    const area = byArea.get(c.areaId) || { id: c.areaId, clients: 0, toPlan: 0 };
    area.clients += 1;
    const planned = (plannedDates.get(c.id) || []).length;
    if (c.needed != null && planned < c.needed) area.toPlan += 1;
    byArea.set(c.areaId, area);
  });
  return [...byArea.values()].map((a) => ({
    id: a.id,
    name: names.get(a.id) ?? "",
    clients: a.clients,
    toPlan: a.toPlan,
    latitude: centres.has(a.id) ? centres.get(a.id).lat : null,
    longitude: centres.has(a.id) ? centres.get(a.id).lng : null,
  })).sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);
}

async function clientsMine(user, query = {}) {
  const { ctx, person } = await plannerContext(user);
  const month = monthOrNext(ctx, query.month);
  const programs = await tourProgramRepository.findForMonth(
    ctx.companyId,
    firstOf(month),
    [person.id],
  );
  const days = await tourProgramRepository.findDays(ctx.companyId, programs.map((p) => p.id));
  const clientRows = await tourPlanData.clientsFor(ctx.companyId, [person.id]);
  const clients = clientRows.map(toClient).filter((c) => c.assigned);
  const areaIds = [...new Set(clients.map((c) => c.areaId).filter(Boolean))];
  const areaRows = await tourPlanData.areaCentres(ctx.companyId, areaIds);
  const plannedDates = plannedDatesOf(days);
  return {
    month,
    areas: areasOf(
      clients,
      plannedDates,
      centresMap(areaRows),
      new Map(areaRows.map((a) => [a.id, a.name])),
    ),
    clients: clients.map((c) => ({
      ...toPlanClient(c),
      typeCode: c.typeCode,
      categoryColor: c.categoryColor,
      needed: c.needed,
      plannedDates: [...(plannedDates.get(c.id) || [])].sort(),
    })),
  };
}

module.exports = {
  plannerContext, monthOrNext, ownProgram, changeRequestsOf, historyOf, getMine, clientsMine,
};
