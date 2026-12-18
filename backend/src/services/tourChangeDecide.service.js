// Deciding on change requests (reviewers), cancelling one's own, and the reviewer's list.
const db = require("../config/db");
const tourProgramRepository = require("../repositories/tourProgram.repository");
const changeRepository = require("../repositories/tourChangeRequest.repository");
const writeRepository = require("../repositories/tourProgramWrite.repository");
const { requireCompanyId } = require("./companyContext");
const { tourContext } = require("./tourContext");
const { accessTo, peopleInScope } = require("./tourAccess");
const { writeDay } = require("./tourProgramDays.service");
const { activityTypeFor, syncDays } = require("./tourProgramApply");
const { logTour, addEvent } = require("./tourAudit");
const { toChangeRequests, diffOf } = require("./tourChangeDto");
const { firstOf } = require("./tourCalendar");
const {
  tourError, invalid, forbidden, notFound, wrongStatus,
} = require("./tourErrors");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { TOUR_STATUSES: S, CHANGE_STATUSES: C, TOUR_EVENTS } = require("../constants/tourRules");

const notFoundRequest = () => notFound("Change request not found.");

async function lockPending(tx, companyId, id) {
  const locked = await changeRepository.lock(tx, companyId, id);
  if (!locked || locked.status !== C.PENDING) {
    throw wrongStatus("This request was already decided.");
  }
}

function eventOf(row, event, by, note = null) {
  return {
    companyId: row.company_id,
    userId: row.user_id,
    planMonth: firstOf(row.month),
    programId: row.tour_program_id,
    date: row.work_date,
    note,
    by,
  };
}

async function present(companyId, id, access) {
  const row = await changeRepository.findById(companyId, id);
  return (await toChangeRequests(companyId, [row], access))[0];
}

async function cancel(context, id) {
  const { user } = context;
  const companyId = requireCompanyId(user);
  const row = await changeRepository.findById(companyId, id);
  if (!row || row.user_id !== user.id) throw notFoundRequest();
  if (row.status !== C.PENDING) throw wrongStatus("Only a waiting request can be cancelled.");
  await db.withTransaction(async (tx) => {
    await lockPending(tx, companyId, id);
    await changeRepository.decide(tx, {
      companyId, id, status: C.CANCELLED, note: null, userId: user.id, byReviewer: false,
    });
    await addEvent(tx, TOUR_EVENTS.CHANGE_CANCELLED, eventOf(row, null, user.id));
  });
  await logTour(context, AUDIT_EVENTS.TOUR_CHANGE_CANCELLED, {
    companyId,
    entityType: "TOUR_CHANGE_REQUEST",
    entityId: id,
    before: { status: C.PENDING },
    after: { status: C.CANCELLED },
  });
  const { today } = await tourContext(companyId);
  return present(companyId, id, { viewerId: user.id, today, mayDecide: () => false });
}

// Removed clients join the target day (a planned field day, today or later).
async function moveRemoved(tx, ctx, row, actorId) {
  const { removed } = diffOf(row);
  if (!row.move_removed_to || removed.length === 0) return [];
  const days = await tourProgramRepository.findDays(ctx.companyId, [row.tour_program_id], tx);
  const target = days.find((d) => d.work_date === row.move_removed_to);
  if (!target || !target.dt_visits_expected || target.work_date < ctx.today) {
    throw invalid("The day to move removed clients to is no longer a planned field day.");
  }
  const accountIds = [...new Set([...(target.account_ids || []), ...removed])];
  await writeRepository.replaceDayLinks(tx, {
    companyId: ctx.companyId,
    dayId: target.id,
    areaIds: (target.areas || []).map((a) => a.id),
    accountIds,
    actorId,
  });
  return [target.id];
}

async function applyChange(ctx, row, user, note) {
  const activityTypeId = await activityTypeFor(ctx);
  await db.withTransaction(async (tx) => {
    await lockPending(tx, ctx.companyId, row.id);
    const program = await tourProgramRepository.lockById(tx, ctx.companyId, row.tour_program_id);
    if (!program || program.status !== S.APPROVED) throw wrongStatus("The plan is not approved.");
    const input = {
      dayTypeId: row.day_type_id,
      areaIds: row.area_ids || [],
      accountIds: row.account_ids || [],
      jointUserId: row.joint_user_id ?? null,
      note: row.day_note ?? null,
    };
    const dayId = await writeDay(tx, ctx, {
      programId: row.tour_program_id, date: row.work_date, input,
    }, user.id);
    const moved = await moveRemoved(tx, ctx, row, user.id);
    await syncDays(tx, ctx, { dayIds: [dayId, ...moved], actorId: user.id, activityTypeId });
    await changeRepository.decide(tx, {
      companyId: ctx.companyId,
      id: row.id,
      status: C.APPROVED,
      note,
      userId: user.id,
      byReviewer: true,
    });
    await addEvent(tx, TOUR_EVENTS.CHANGE_APPROVED, eventOf(row, null, user.id, note));
  });
}

async function declineChange(ctx, row, user, note) {
  await db.withTransaction(async (tx) => {
    await lockPending(tx, ctx.companyId, row.id);
    await changeRepository.decide(tx, {
      companyId: ctx.companyId,
      id: row.id,
      status: C.DECLINED,
      note,
      userId: user.id,
      byReviewer: true,
    });
    await addEvent(tx, TOUR_EVENTS.CHANGE_DECLINED, eventOf(row, null, user.id, note));
  });
}

// body: { decision: 'APPROVE'|'DECLINE', note?, companyId? } -> ChangeRequest.
async function decide(context, id, body) {
  const { user } = context;
  const companyId = requireCompanyId(user, body.companyId);
  const row = await changeRepository.findById(companyId, id);
  if (!row) throw notFoundRequest();
  const access = await accessTo(user, companyId, row.user_id);
  if (access.isOwner) throw forbidden("You cannot decide on your own change request.");
  if (!access.mayReview) throw notFoundRequest();
  if (row.status !== C.PENDING) throw wrongStatus("This request was already decided.");
  const ctx = await tourContext(companyId);
  if (row.work_date < ctx.today) throw tourError("TOUR_DAY_PAST");
  const note = body.note ? body.note.trim() || null : null;
  const approve = body.decision === "APPROVE";
  await (approve ? applyChange : declineChange)(ctx, row, user, note);
  await logTour(context, approve
    ? AUDIT_EVENTS.TOUR_CHANGE_APPROVED : AUDIT_EVENTS.TOUR_CHANGE_DECLINED, {
    companyId,
    entityType: "TOUR_CHANGE_REQUEST",
    entityId: id,
    before: { status: C.PENDING, day: row.before_snapshot },
    after: { status: approve ? C.APPROVED : C.DECLINED, note },
  });
  return present(companyId, id, { viewerId: user.id, today: ctx.today, mayDecide: () => true });
}

// query: { month?, status: 'PENDING'|'ALL', companyId? } -> { items }.
async function list(user, query = {}) {
  const companyId = requireCompanyId(user, query.companyId);
  const ctx = await tourContext(companyId);
  const people = await peopleInScope(user, companyId);
  if (people.length === 0) return { items: [] };
  const rows = await changeRepository.list(companyId, {
    userIds: people.map((p) => p.id),
    planMonth: query.month ? firstOf(query.month) : null,
    status: query.status === "ALL" ? null : C.PENDING,
  });
  const items = await toChangeRequests(companyId, rows, {
    viewerId: user.id, today: ctx.today, mayDecide: () => true,
  });
  return { items };
}

module.exports = {
  cancel, decide, list, moveRemoved,
};
