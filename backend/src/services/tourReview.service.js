// One plan seen by its owner or a reviewer, and the review itself: approve (which makes the
// planned visits) or send back with a note. Never one's own plan.
const db = require("../config/db");
const tourProgramRepository = require("../repositories/tourProgram.repository");
const writeRepository = require("../repositories/tourProgramWrite.repository");
const tourPlanData = require("../repositories/tourPlanData.repository");
const { requireCompanyId } = require("./companyContext");
const { tourContext } = require("./tourContext");
const { accessTo, peopleInScope } = require("./tourAccess");
const { loadOne } = require("./tourProgramLoad");
const { changeRequestsOf, historyOf } = require("./tourProgramMine.service");
const { eventValues } = require("./tourProgramDays.service");
const { activityTypeFor, applyApproval } = require("./tourProgramApply");
const { logTour, addEvent } = require("./tourAudit");
const {
  notFound, forbidden, invalid, wrongStatus,
} = require("./tourErrors");
const { firstOf, addMonths } = require("./tourCalendar");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { TOUR_STATUSES: S, TOUR_EVENTS } = require("../constants/tourRules");

// A plan the viewer may see: { ctx, row, access, person }; 404 otherwise.
async function viewable(user, id, requestedCompanyId) {
  const companyId = requireCompanyId(user, requestedCompanyId);
  const row = await tourProgramRepository.findById(companyId, id);
  if (!row) throw notFound();
  const access = await accessTo(user, companyId, row.user_id);
  if (!access.canView) throw notFound();
  const [ctx, [person]] = await Promise.all([
    tourContext(companyId),
    tourPlanData.people(companyId, { userIds: [row.user_id] }),
  ]);
  if (!person) throw notFound();
  return {
    ctx, row, access, person,
  };
}

async function reviewable(user, id, companyId) {
  const found = await viewable(user, id, companyId);
  if (found.access.isOwner) throw forbidden("You cannot review your own plan.");
  if (!found.access.mayReview) throw forbidden("You cannot review this plan.");
  return found;
}

// Among the sent plans of the month in the viewer's scope, oldest sent first (index 0-based).
async function navOf(user, ctx, row, mayReview) {
  if (!mayReview) {
    return {
      prevId: null, nextId: null, index: null, total: 0,
    };
  }
  const people = await peopleInScope(user, ctx.companyId);
  const programs = (await tourProgramRepository.findForMonth(
    ctx.companyId,
    firstOf(row.month),
    people.map((p) => p.id),
  )).filter((p) => p.status === S.SUBMITTED)
    .sort((a, b) => new Date(a.submitted_at) - new Date(b.submitted_at) || a.id - b.id);
  const at = programs.findIndex((p) => p.id === row.id);
  return {
    prevId: at > 0 ? programs[at - 1].id : null,
    nextId: at >= 0 && at < programs.length - 1 ? programs[at + 1].id : null,
    index: at >= 0 ? at : null,
    total: programs.length,
  };
}

async function lastMonthOf(ctx, row) {
  const [stats] = await tourProgramRepository.monthStats(
    ctx.companyId,
    firstOf(addMonths(row.month, -1)),
    [row.user_id],
  );
  if (!stats) return { planned: null, donePct: null };
  return {
    planned: stats.visits,
    donePct: stats.linked > 0 ? Math.round((100 * stats.completed) / stats.linked) : null,
  };
}

async function getById(user, id, companyId) {
  const found = await viewable(user, id, companyId);
  const { ctx, row, access } = found;
  if (access.mayReview && row.status === S.SUBMITTED && !row.review_opened_at) {
    await writeRepository.markOpened(db, ctx.companyId, row.id);
  }
  const viewer = { id: user.id, isOwner: access.isOwner, mayReview: access.mayReview };
  const [program, nav, history, changeRequests, lastMonth] = await Promise.all([
    loadOne(ctx, row.month, found.person, viewer),
    navOf(user, ctx, row, access.mayReview),
    historyOf(ctx, row.user_id, row.month),
    changeRequestsOf(ctx, row.id, user.id, () => access.mayReview),
    lastMonthOf(ctx, row),
  ]);
  return {
    ...program, nav, history, changeRequests, lastMonth,
  };
}

async function decideLocked(ctx, user, row, decision) {
  const approve = decision.decision === "APPROVE";
  const activityTypeId = approve ? await activityTypeFor(ctx) : null;
  return db.withTransaction(async (tx) => {
    const locked = await tourProgramRepository.lockById(tx, ctx.companyId, row.id);
    if (!locked || locked.status !== S.SUBMITTED) {
      throw wrongStatus("Only a plan waiting for review can be approved or sent back.");
    }
    await writeRepository.updateProgram(tx, ctx.companyId, row.id, {
      status: approve ? S.APPROVED : S.SENT_BACK,
      reviewedBy: user.id,
      reviewedAt: "NOW",
      reviewNote: decision.note,
    }, user.id);
    await addEvent(tx, approve ? TOUR_EVENTS.APPROVED : TOUR_EVENTS.SENT_BACK, {
      ...eventValues(ctx, locked, user.id, null), note: decision.note,
    });
    if (!approve) return { created: 0, cancelled: 0 };
    return applyApproval(tx, ctx, {
      programId: row.id,
      userId: row.user_id,
      planMonth: firstOf(row.month),
      actorId: user.id,
      activityTypeId,
    });
  });
}

// body: { decision: 'APPROVE'|'SEND_BACK', note?, companyId? }.
async function review(context, id, body) {
  const note = body.note ? body.note.trim() || null : null;
  if (body.decision === "SEND_BACK" && !note) throw invalid("Add a note saying what to fix.");
  const { ctx, row } = await reviewable(context.user, id, body.companyId);
  if (row.status !== S.SUBMITTED) {
    throw wrongStatus("Only a plan waiting for review can be approved or sent back.");
  }
  const made = await decideLocked(ctx, context.user, row, { decision: body.decision, note });
  const approved = body.decision === "APPROVE";
  await logTour(context, approved ? AUDIT_EVENTS.TOUR_APPROVED : AUDIT_EVENTS.TOUR_SENT_BACK, {
    companyId: ctx.companyId,
    entityId: id,
    before: { status: row.status },
    after: { status: approved ? S.APPROVED : S.SENT_BACK, note, ...made },
  });
  return getById(context.user, id, ctx.companyId);
}

module.exports = {
  viewable, reviewable, getById, review, navOf,
};
