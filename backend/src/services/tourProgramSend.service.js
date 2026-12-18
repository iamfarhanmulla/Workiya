// The planner sends their month for approval (straight to APPROVED when approval is not
// required) or takes it back to edit while no reviewer has opened it.
const db = require("../config/db");
const tourProgramRepository = require("../repositories/tourProgram.repository");
const writeRepository = require("../repositories/tourProgramWrite.repository");
const { plannerContext, ownProgram } = require("./tourProgramMine.service");
const { eventValues } = require("./tourProgramDays.service");
const { checkMonth } = require("./tourDayInput");
const { activityTypeFor, applyApproval } = require("./tourProgramApply");
const { logTour, addEvent } = require("./tourAudit");
const { tourError, wrongStatus } = require("./tourErrors");
const { firstOf } = require("./tourCalendar");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { TOUR_STATUSES: S, EDITABLE_STATUSES, TOUR_EVENTS } = require("../constants/tourRules");

async function lockedOwn(tx, ctx, programId, check) {
  const row = await tourProgramRepository.lockById(tx, ctx.companyId, programId);
  if (!row) throw tourError("TOUR_PROGRAM_EMPTY");
  check(row);
  return row;
}

function sendFields(approve) {
  if (!approve) return { status: S.SUBMITTED, submittedAt: "NOW", reviewOpenedAt: null };
  return {
    status: S.APPROVED,
    submittedAt: "NOW",
    reviewOpenedAt: null,
    reviewedBy: null,
    reviewedAt: "NOW",
    reviewNote: null,
  };
}

async function sendLocked(ctx, user, program, activityTypeId) {
  const approve = !ctx.rules.approvalRequired;
  return db.withTransaction(async (tx) => {
    const row = await lockedOwn(tx, ctx, program.id, (r) => {
      if (!EDITABLE_STATUSES.includes(r.status)) throw wrongStatus("This plan was already sent.");
    });
    await writeRepository.updateProgram(tx, ctx.companyId, row.id, sendFields(approve), user.id);
    await addEvent(tx, TOUR_EVENTS.SENT, eventValues(ctx, row, user.id, null));
    if (!approve) return { status: S.SUBMITTED, before: row.status };
    const made = await applyApproval(tx, ctx, {
      programId: row.id,
      userId: row.user_id,
      planMonth: firstOf(row.month),
      actorId: user.id,
      activityTypeId,
    });
    await addEvent(tx, TOUR_EVENTS.APPROVED, {
      ...eventValues(ctx, row, user.id, null), note: "Approval is not needed",
    });
    return { status: S.APPROVED, before: row.status, ...made };
  });
}

async function send(context, body) {
  const { user } = context;
  const { ctx, person } = await plannerContext(user);
  checkMonth(ctx, body.month);
  const program = await ownProgram(ctx, person, user, body.month);
  if (!program.id || program.totals.plannedDays === 0) throw tourError("TOUR_PROGRAM_EMPTY");
  const activityTypeId = ctx.rules.approvalRequired ? null : await activityTypeFor(ctx);
  const result = await sendLocked(ctx, user, program, activityTypeId);
  await logTour(context, AUDIT_EVENTS.TOUR_SENT, {
    companyId: ctx.companyId,
    entityId: program.id,
    before: { status: result.before },
    after: { status: S.SUBMITTED, month: body.month, plannedDays: program.totals.plannedDays },
  });
  if (result.status === S.APPROVED) {
    await logTour(context, AUDIT_EVENTS.TOUR_APPROVED, {
      companyId: ctx.companyId,
      entityId: program.id,
      after: { status: S.APPROVED, created: result.created, cancelled: result.cancelled },
    });
  }
  return { program: await ownProgram(ctx, person, user, body.month) };
}

async function withdraw(context, body) {
  const { user } = context;
  const { ctx, person } = await plannerContext(user);
  checkMonth(ctx, body.month);
  const program = await ownProgram(ctx, person, user, body.month);
  if (!program.id) throw tourError("TOUR_PROGRAM_LOCKED", "This plan was not sent.");
  await db.withTransaction(async (tx) => {
    const row = await lockedOwn(tx, ctx, program.id, (r) => {
      if (r.status !== S.SUBMITTED || r.review_opened_at) {
        throw tourError("TOUR_PROGRAM_LOCKED", r.status === S.SUBMITTED
          ? "Your reviewer has already opened this plan." : "This plan is not waiting for review.");
      }
    });
    await writeRepository.updateProgram(tx, ctx.companyId, row.id, {
      status: S.DRAFT, submittedAt: null,
    }, user.id);
    await addEvent(tx, TOUR_EVENTS.WITHDRAWN, eventValues(ctx, row, user.id, null));
  });
  await logTour(context, AUDIT_EVENTS.TOUR_WITHDRAWN, {
    companyId: ctx.companyId,
    entityId: program.id,
    before: { status: S.SUBMITTED },
    after: { status: S.DRAFT },
  });
  return { program: await ownProgram(ctx, person, user, body.month) };
}

module.exports = { send, withdraw, sendFields };
