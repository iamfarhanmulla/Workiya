// Approving many plans at once, and a reviewer's comments on dates of a sent plan.
const db = require("../config/db");
const extras = require("../repositories/tourProgramExtras.repository");
const AppError = require("../utils/AppError");
const { requireCompanyId } = require("./companyContext");
const { reviewable, review } = require("./tourReview.service");
const { logTour } = require("./tourAudit");
const { toComment } = require("./dto/tourProgram.dto");
const {
  invalid, wrongStatus, forbidden, notFound,
} = require("./tourErrors");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { TOUR_STATUSES: S } = require("../constants/tourRules");

const MAX_BULK = 100;

// Approves each plan it can; the others are skipped with the reason.
async function approveMany(context, ids, requestedCompanyId) {
  const companyId = requireCompanyId(context.user, requestedCompanyId);
  const approved = [];
  const skipped = [];
  // eslint-disable-next-line no-restricted-syntax -- one review at a time, each audited
  for (const id of [...new Set(ids)].slice(0, MAX_BULK)) {
    try {
      // eslint-disable-next-line no-await-in-loop -- reviews run one after another
      await review(context, id, { decision: "APPROVE", companyId });
      approved.push(id);
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      skipped.push({ id, reason: err.message });
    }
  }
  return { approved, skipped };
}

// body: { date, body, companyId? } -> Comment.
async function addComment(context, programId, body) {
  const { ctx, row } = await reviewable(context.user, programId, body.companyId);
  if (row.status !== S.SUBMITTED) throw wrongStatus("Comments are added while a plan waits.");
  if (body.date.slice(0, 7) !== row.month) throw invalid("Pick a date of this plan's month.");
  const id = await db.withTransaction((tx) => extras.insertComment(tx, {
    companyId: ctx.companyId,
    programId,
    date: body.date,
    body: body.body.trim(),
    userId: context.user.id,
  }));
  await logTour(context, AUDIT_EVENTS.TOUR_COMMENT_ADDED, {
    companyId: ctx.companyId, entityId: programId, after: { commentId: id, date: body.date },
  });
  const rows = await extras.commentsFor(ctx.companyId, [programId]);
  return toComment(rows.find((r) => r.id === id), context.user.id);
}

// Only the author removes a comment.
async function deleteComment(context, commentId, requestedCompanyId) {
  const companyId = requireCompanyId(context.user, requestedCompanyId);
  const comment = await extras.findComment(companyId, commentId);
  if (!comment) throw notFound("Comment not found.");
  if (comment.created_by !== context.user.id) throw forbidden("Only the author can remove it.");
  await extras.deleteComment(companyId, commentId, context.user.id);
  await logTour(context, AUDIT_EVENTS.TOUR_COMMENT_DELETED, {
    companyId,
    entityId: comment.tour_program_id,
    before: { commentId, date: comment.work_date, body: comment.body },
  });
  return { id: commentId };
}

module.exports = {
  approveMany, addComment, deleteComment, MAX_BULK,
};
