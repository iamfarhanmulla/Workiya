// Changes to an approved plan (change mode WITH_APPROVAL): the planner asks for a new version of
// a future day; the approved day stays until a reviewer decides. Approving replaces the day,
// optionally moves removed clients to another planned field day, and the visits follow.
const db = require("../config/db");
const changeRepository = require("../repositories/tourChangeRequest.repository");
const { isUniqueViolation } = require("../repositories/sqlErrors");
const { plannerContext, ownProgram } = require("./tourProgramMine.service");
const { checkDate, checkDayInput } = require("./tourDayInput");
const { logTour, addEvent } = require("./tourAudit");
const { toChangeRequests } = require("./tourChangeDto");
const { firstOf } = require("./tourCalendar");
const { tourError, invalid } = require("./tourErrors");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const {
  TOUR_STATUSES: S, CHANGE_MODES, TOUR_EVENTS, REASONS,
} = require("../constants/tourRules");

function snapshotOf(day) {
  if (!day || !day.planned) return null;
  return {
    dayTypeId: day.dayType.id,
    name: day.dayType.name,
    areas: day.areas,
    accountIds: day.clients.map((c) => c.id),
  };
}

function assertChangeable(ctx, program) {
  if (!program.id || program.status !== S.APPROVED) {
    throw tourError("TOUR_PROGRAM_LOCKED", "Only an approved plan takes change requests.");
  }
  if (ctx.rules.changeMode !== CHANGE_MODES.WITH_APPROVAL) {
    throw tourError("TOUR_PROGRAM_LOCKED", ctx.rules.changeMode === CHANGE_MODES.FREELY
      ? "Change the day directly." : "This plan is approved and cannot be changed.");
  }
}

// The day removed clients move to: a planned field day of the same plan, today or later.
function checkMoveTo(ctx, program, date, moveTo) {
  if (!moveTo) return null;
  const target = program.days.find((d) => d.date === moveTo);
  if (moveTo === date || moveTo < ctx.today || !target || !target.planned
    || !target.dayType.visitsExpected) {
    throw invalid("Move removed clients to a planned field day of this month, today or later.");
  }
  return moveTo;
}

function requestAccess(ctx, user) {
  return { viewerId: user.id, today: ctx.today, mayDecide: () => false };
}

async function insertRequest(ctx, user, program, values) {
  try {
    return await db.withTransaction(async (tx) => {
      const id = await changeRepository.insert(tx, values);
      await addEvent(tx, TOUR_EVENTS.CHANGE_REQUESTED, {
        companyId: ctx.companyId,
        userId: user.id,
        planMonth: firstOf(program.month),
        programId: program.id,
        date: values.date,
        note: REASONS[values.reasonCode],
        by: user.id,
      });
      return id;
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw tourError("TOUR_CHANGE_PENDING");
    throw err;
  }
}

// body: { month, date, dayTypeId, areaIds?, accountIds?, jointUserId?, dayNote?, reasonCode,
// note?, moveRemovedTo? } -> ChangeRequest.
async function create(context, body) {
  const { user } = context;
  const { ctx, person } = await plannerContext(user);
  if (body.date.slice(0, 7) !== body.month) throw invalid("Pick a date of this month.");
  checkDate(ctx, body.date);
  const note = body.note ? body.note.trim() || null : null;
  if (body.reasonCode === "OTHER" && !note) throw invalid("Say why the day changes.");
  const program = await ownProgram(ctx, person, user, body.month);
  assertChangeable(ctx, program);
  const input = await checkDayInput(ctx, user.id, { ...body, note: body.dayNote });
  const id = await insertRequest(ctx, user, program, {
    companyId: ctx.companyId,
    programId: program.id,
    date: body.date,
    reasonCode: body.reasonCode,
    note,
    dayTypeId: input.dayTypeId,
    areaIds: input.areaIds,
    accountIds: input.accountIds,
    jointUserId: input.jointUserId,
    dayNote: input.note,
    moveRemovedTo: checkMoveTo(ctx, program, body.date, body.moveRemovedTo),
    before: snapshotOf(program.days.find((d) => d.date === body.date)),
    userId: user.id,
  });
  await logTour(context, AUDIT_EVENTS.TOUR_CHANGE_REQUESTED, {
    companyId: ctx.companyId,
    entityType: "TOUR_CHANGE_REQUEST",
    entityId: id,
    after: {
      programId: program.id, date: body.date, reasonCode: body.reasonCode, ...input,
    },
  });
  const row = await changeRepository.findById(ctx.companyId, id);
  return (await toChangeRequests(ctx.companyId, [row], requestAccess(ctx, user)))[0];
}

module.exports = {
  create, snapshotOf, assertChangeable, checkMoveTo, requestAccess,
};
