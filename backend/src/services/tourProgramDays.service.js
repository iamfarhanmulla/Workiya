// The planner saves or clears one day of their own month. Allowed in a draft or sent-back plan,
// or in an approved plan when changes are free (then the planned visits follow).
const db = require("../config/db");
const tourProgramRepository = require("../repositories/tourProgram.repository");
const writeRepository = require("../repositories/tourProgramWrite.repository");
const { plannerContext, ownProgram } = require("./tourProgramMine.service");
const { checkDate, checkDayInput } = require("./tourDayInput");
const { activityTypeFor, syncDays } = require("./tourProgramApply");
const { logTour, addEvent } = require("./tourAudit");
const { tourError } = require("./tourErrors");
const { firstOf } = require("./tourCalendar");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const {
  TOUR_STATUSES: S, CHANGE_MODES, EDITABLE_STATUSES, TOUR_EVENTS,
} = require("../constants/tourRules");

// 'DRAFT' (edit freely) or 'FREELY' (approved, visits follow); refuses everything else.
function editMode(row, rules) {
  if (!row || EDITABLE_STATUSES.includes(row.status)) return "DRAFT";
  if (row.status === S.SUBMITTED) {
    throw tourError("TOUR_PROGRAM_LOCKED", "This plan is waiting for review. Take it back first.");
  }
  if (rules.changeMode === CHANGE_MODES.FREELY) return "FREELY";
  if (rules.changeMode === CHANGE_MODES.WITH_APPROVAL) {
    throw tourError("TOUR_PROGRAM_LOCKED", "This plan is approved. Ask for a change instead.");
  }
  throw tourError("TOUR_PROGRAM_LOCKED", "This plan is approved and cannot be changed.");
}

// Writes the day (new or updated) with its areas and clients. -> day id.
async function writeDay(tx, ctx, { programId, date, input }, actorId) {
  const existing = await tourProgramRepository.lockDay(tx, ctx.companyId, programId, date);
  const values = {
    companyId: ctx.companyId,
    programId,
    date,
    dayTypeId: input.dayTypeId,
    jointUserId: input.jointUserId,
    note: input.note,
    actorId,
  };
  const dayId = existing
    ? (await writeRepository.updateDay(tx, { ...values, dayId: existing.id }), existing.id)
    : await writeRepository.insertDay(tx, values);
  await writeRepository.replaceDayLinks(tx, {
    companyId: ctx.companyId,
    dayId,
    areaIds: input.areaIds,
    accountIds: input.accountIds,
    actorId,
  });
  return dayId;
}

// The person's program for the month (created as DRAFT), locked, plus a CREATED event.
async function openProgram(tx, ctx, userId, month) {
  const planMonth = firstOf(month);
  const { row, created } = await writeRepository.ensureProgram(tx, {
    companyId: ctx.companyId, userId, planMonth, actorId: userId,
  });
  if (created) {
    await addEvent(tx, TOUR_EVENTS.CREATED, {
      companyId: ctx.companyId, userId, planMonth, programId: row.id, by: userId,
    });
  }
  return row;
}

function eventValues(ctx, row, userId, date) {
  return {
    companyId: ctx.companyId,
    userId: row.user_id,
    planMonth: firstOf(row.month),
    programId: row.id,
    date,
    by: userId,
  };
}

async function saveDay(context, date, body) {
  const { user } = context;
  const { ctx, person } = await plannerContext(user);
  checkDate(ctx, date);
  const input = await checkDayInput(ctx, user.id, body);
  const result = await db.withTransaction(async (tx) => {
    const row = await openProgram(tx, ctx, user.id, date.slice(0, 7));
    const mode = editMode(row, ctx.rules);
    const dayId = await writeDay(tx, ctx, { programId: row.id, date, input }, user.id);
    if (mode === "FREELY") {
      const activityTypeId = await activityTypeFor(ctx);
      await syncDays(tx, ctx, { dayIds: [dayId], actorId: user.id, activityTypeId });
    }
    const event = mode === "FREELY" ? TOUR_EVENTS.DAY_CHANGED : TOUR_EVENTS.DAY_SAVED;
    await addEvent(tx, event, eventValues(ctx, row, user.id, date));
    return { programId: row.id, mode };
  });
  await logTour(context, result.mode === "FREELY"
    ? AUDIT_EVENTS.TOUR_DAY_CHANGED : AUDIT_EVENTS.TOUR_DAY_SAVED, {
    companyId: ctx.companyId,
    entityId: result.programId,
    after: {
      date,
      dayTypeId: input.dayTypeId,
      areaIds: input.areaIds,
      accountIds: input.accountIds,
      jointUserId: input.jointUserId,
    },
  });
  return { program: await ownProgram(ctx, person, user, date.slice(0, 7)) };
}

async function removeDay(ctx, userId, programId, date) {
  return db.withTransaction(async (tx) => {
    const row = await tourProgramRepository.lockById(tx, ctx.companyId, programId);
    const mode = editMode(row, ctx.rules);
    const day = await tourProgramRepository.lockDay(tx, ctx.companyId, programId, date);
    if (!day) return null;
    await writeRepository.deleteDay(tx, {
      companyId: ctx.companyId, dayId: day.id, actorId: userId,
    });
    if (mode === "FREELY") {
      const activityTypeId = await activityTypeFor(ctx);
      await syncDays(tx, ctx, { dayIds: [day.id], actorId: userId, activityTypeId });
    }
    const event = mode === "FREELY" ? TOUR_EVENTS.DAY_CHANGED : TOUR_EVENTS.DAY_CLEARED;
    await addEvent(tx, event, eventValues(ctx, row, userId, date));
    return { mode };
  });
}

async function clearDay(context, date) {
  const { user } = context;
  const { ctx, person } = await plannerContext(user);
  checkDate(ctx, date);
  const month = date.slice(0, 7);
  const [program] = await tourProgramRepository.findForMonth(
    ctx.companyId,
    firstOf(month),
    [user.id],
  );
  const removed = program ? await removeDay(ctx, user.id, program.id, date) : null;
  if (removed) {
    await logTour(context, removed.mode === "FREELY"
      ? AUDIT_EVENTS.TOUR_DAY_CHANGED : AUDIT_EVENTS.TOUR_DAY_CLEARED, {
      companyId: ctx.companyId,
      entityId: program.id,
      before: { date },
      after: { date, cleared: true },
    });
  }
  return { program: await ownProgram(ctx, person, user, month) };
}

module.exports = {
  editMode, writeDay, openProgram, eventValues, saveDay, clearDay,
};
