// Loads everything monthly plans are built from, for one person or a whole team at once (a
// few set-based queries), and builds the API's TourProgram per person.
const tourProgramRepository = require("../repositories/tourProgram.repository");
const tourPlanData = require("../repositories/tourPlanData.repository");
const extras = require("../repositories/tourProgramExtras.repository");
const { toClient, centresMap } = require("./dto/tourProgram.dto");
const { buildProgram, groupBy } = require("./tourProgramBuild");
const { firstOf, addMonths } = require("./tourCalendar");
const { ROLES } = require("../constants/roles");

function areaIdsOf(dayRows, clientRows) {
  const ids = new Set();
  dayRows.forEach((d) => (d.areas || []).forEach((a) => ids.add(a.id)));
  clientRows.forEach((c) => {
    if (c.area_id) ids.add(c.area_id);
  });
  return [...ids];
}

async function lastMonthVisits(ctx, month, userIds) {
  const rows = await tourProgramRepository.monthStats(
    ctx.companyId,
    firstOf(addMonths(month, -1)),
    userIds,
  );
  return new Map(rows.map((r) => [r.user_id, r]));
}

// Joint working named on the team's plans: only on a manager's own plan, when the rule is on.
async function teamJointOf(ctx, month, person) {
  if (!ctx.rules.jointOnManagerPlan || person.role_code !== ROLES.MANAGER) return [];
  return extras.teamJointFor(ctx.companyId, firstOf(month), person.id);
}

async function loadRows(ctx, month, userIds) {
  const programs = await tourProgramRepository.findForMonth(
    ctx.companyId,
    firstOf(month),
    userIds,
  );
  const programIds = programs.map((p) => p.id);
  const [days, clientRows, comments, pending, last] = await Promise.all([
    tourProgramRepository.findDays(ctx.companyId, programIds),
    tourPlanData.clientsFor(ctx.companyId, userIds, programIds),
    extras.commentsFor(ctx.companyId, programIds),
    extras.pendingChangesFor(ctx.companyId, programIds),
    lastMonthVisits(ctx, month, userIds),
  ]);
  const centres = centresMap(await tourPlanData.areaCentres(
    ctx.companyId,
    areaIdsOf(days, clientRows),
  ));
  return {
    programs, days, clientRows, comments, pending, last, centres,
  };
}

// people: tourPlanData.people() rows. viewerOf(person) -> { id, isOwner, mayReview }.
// options.teamJoint: also load joint working of the team (single manager's own plan).
// -> Map(userId -> TourProgram)
async function loadPrograms(ctx, month, people, viewerOf, options = {}) {
  const userIds = people.map((p) => p.id);
  const rows = await loadRows(ctx, month, userIds);
  const programByUser = new Map(rows.programs.map((p) => [p.user_id, p]));
  const daysByProgram = groupBy(rows.days, "tour_program_id");
  const clientsByUser = groupBy(rows.clientRows, "user_id");
  const commentsByProgram = groupBy(rows.comments, "tour_program_id");
  const pendingByProgram = groupBy(rows.pending, "tour_program_id");
  const result = new Map();
  // eslint-disable-next-line no-restricted-syntax -- one person after another
  for (const person of people) {
    const program = programByUser.get(person.id) || null;
    const pid = program ? program.id : null;
    const last = rows.last.get(person.id);
    result.set(person.id, buildProgram({
      ctx,
      month,
      person,
      program,
      days: daysByProgram.get(pid) || [],
      clients: (clientsByUser.get(person.id) || []).map(toClient),
      centres: rows.centres,
      comments: commentsByProgram.get(pid) || [],
      pending: pendingByProgram.get(pid) || [],
      // eslint-disable-next-line no-await-in-loop -- only for a single manager's own plan
      teamJoint: options.teamJoint ? await teamJointOf(ctx, month, person) : [],
      lastMonthVisits: last ? last.visits : null,
      viewer: viewerOf(person),
    }));
  }
  return result;
}

async function loadOne(ctx, month, person, viewer) {
  const map = await loadPrograms(ctx, month, [person], () => viewer, { teamJoint: true });
  return map.get(person.id);
}

module.exports = { loadPrograms, loadOne, lastMonthVisits };
