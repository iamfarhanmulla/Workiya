// "Copy last month" and "Auto-fill month": both fill only the EMPTY working dates from today on.
const db = require("../config/db");
const tourPlanData = require("../repositories/tourPlanData.repository");
const tourProgramRepository = require("../repositories/tourProgram.repository");
const { plannerContext, ownProgram } = require("./tourProgramMine.service");
const {
  editMode, writeDay, openProgram, eventValues,
} = require("./tourProgramDays.service");
const { checkMonth, ownClientIds } = require("./tourDayInput");
const { plannableDayTypes, fieldDayType } = require("./tourContext");
const { activityTypeFor, syncDays } = require("./tourProgramApply");
const { logTour, addEvent } = require("./tourAudit");
const { autoFill } = require("./tourAutoFill");
const { toClient, centresMap } = require("./dto/tourProgram.dto");
const { addMonths, sameWeekdayIn } = require("./tourCalendar");
const { invalid } = require("./tourErrors");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { TOUR_EVENTS, MAX_MANAGER_LEVELS } = require("../constants/tourRules");

function emptyDates(program, today) {
  return program.days.filter((d) => !d.weekOff && !d.planned && d.date >= today)
    .map((d) => d.date);
}

// Writes the fills ([{ date, input }]) into the locked program, skipping dates planned
// meanwhile. -> { programId, filled }.
async function writeFills(ctx, userId, month, fills, event) {
  return db.withTransaction(async (tx) => {
    const row = await openProgram(tx, ctx, userId, month);
    const mode = editMode(row, ctx.rules);
    const dayIds = [];
    // eslint-disable-next-line no-restricted-syntax -- statements run in order in the transaction
    for (const fill of fills) {
      // eslint-disable-next-line no-await-in-loop -- one day after another
      if (!(await tourProgramRepository.lockDay(tx, ctx.companyId, row.id, fill.date))) {
        // eslint-disable-next-line no-await-in-loop -- one day after another
        dayIds.push(await writeDay(tx, ctx, { programId: row.id, ...fill }, userId));
      }
    }
    if (mode === "FREELY" && dayIds.length > 0) {
      const activityTypeId = await activityTypeFor(ctx);
      await syncDays(tx, ctx, { dayIds, actorId: userId, activityTypeId });
    }
    await addEvent(tx, event, {
      ...eventValues(ctx, row, userId, null), note: `${dayIds.length} days filled`,
    });
    return { programId: row.id, filled: dayIds.length };
  });
}

async function finish(context, { ctx, person, month }, result, auditEvent) {
  await logTour(context, auditEvent, {
    companyId: ctx.companyId, entityId: result.programId, after: { month, filled: result.filled },
  });
  return {
    program: await ownProgram(ctx, person, context.user, month),
    filled: result.filled,
  };
}

// Last month's day on the same weekday of the same week of the month, kept only with what is
// still valid (active day type, active areas, my clients, my managers).
async function copyFills(ctx, user, last, dates) {
  const types = new Map(plannableDayTypes(ctx).map((t) => [t.id, t]));
  const [own, chain] = await Promise.all([
    ownClientIds(ctx.companyId, user.id),
    tourPlanData.managerChain(ctx.companyId, user.id, MAX_MANAGER_LEVELS),
  ]);
  const areaIds = [...new Set(last.days.flatMap((d) => d.areas.map((a) => a.id)))];
  const validAreas = new Set(await tourPlanData.validAreaIds(ctx.companyId, areaIds));
  const lastByDate = new Map(last.days.filter((d) => d.planned).map((d) => [d.date, d]));
  return dates.map((date) => {
    const src = lastByDate.get(sameWeekdayIn(last.month, date));
    const type = src && types.get(src.dayType.id);
    if (!type) return null;
    const field = type.visitsExpected;
    return {
      date,
      input: {
        dayTypeId: type.id,
        areaIds: field ? src.areas.map((a) => a.id).filter((id) => validAreas.has(id)) : [],
        accountIds: field ? src.clients.map((c) => c.id).filter((id) => own.has(id)) : [],
        jointUserId: src.joint && chain.some((p) => p.id === src.joint.id) ? src.joint.id : null,
        note: src.note,
      },
    };
  }).filter(Boolean);
}

async function copyLast(context, body) {
  const { user } = context;
  const { ctx, person } = await plannerContext(user);
  checkMonth(ctx, body.month);
  const current = await ownProgram(ctx, person, user, body.month);
  editMode(current.id ? { status: current.status } : null, ctx.rules);
  const last = await ownProgram(ctx, person, user, addMonths(body.month, -1));
  const fills = await copyFills(ctx, user, last, emptyDates(current, ctx.today));
  const result = await writeFills(ctx, user.id, body.month, fills, TOUR_EVENTS.COPIED);
  return finish(context, { ctx, person, month: body.month }, result, AUDIT_EVENTS.TOUR_COPIED);
}

async function autoFillInput(ctx, user, current) {
  const clients = (await tourPlanData.clientsFor(ctx.companyId, [user.id]))
    .map(toClient).filter((c) => c.assigned);
  const areaIds = [...new Set(clients.map((c) => c.areaId).filter(Boolean))];
  const areas = (await tourPlanData.areaCentres(ctx.companyId, areaIds));
  const centres = centresMap(areas);
  const planned = new Map();
  current.days.forEach((d) => d.clients.forEach((c) => {
    planned.set(c.id, [...(planned.get(c.id) || []), d.date]);
  }));
  return {
    dates: emptyDates(current, ctx.today),
    clients,
    areas: areas.map((a) => ({
      id: a.id,
      latitude: centres.has(a.id) ? centres.get(a.id).lat : null,
      longitude: centres.has(a.id) ? centres.get(a.id).lng : null,
    })),
    planned,
    rules: { ...ctx.rules, workingDays: current.totals.workingDays },
  };
}

async function autoFillMonth(context, body) {
  const { user } = context;
  const { ctx, person } = await plannerContext(user);
  checkMonth(ctx, body.month);
  const type = fieldDayType(ctx);
  if (!type) throw invalid("Add a day type with visits in Settings first.");
  const current = await ownProgram(ctx, person, user, body.month);
  editMode(current.id ? { status: current.status } : null, ctx.rules);
  const plan = autoFill(await autoFillInput(ctx, user, current));
  const fills = plan.map((p) => ({
    date: p.date,
    input: {
      dayTypeId: type.id,
      areaIds: p.areaIds,
      accountIds: p.accountIds,
      jointUserId: null,
      note: null,
    },
  }));
  const result = await writeFills(ctx, user.id, body.month, fills, TOUR_EVENTS.AUTO_FILLED);
  return finish(context, { ctx, person, month: body.month }, result, AUDIT_EVENTS.TOUR_AUTO_FILLED);
}

module.exports = {
  copyLast, autoFillMonth, emptyDates, copyFills,
};
