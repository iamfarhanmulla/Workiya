const workDayRepository = require("../repositories/workDay.repository");
const { viewableDay } = require("./dayAccess");
const { lockedUpdate, auditDay, reload } = require("./workDayWrite");
const { isLocked } = require("./dayStatus");
const { dayFacts } = require("./dto/workDay.dto");
const { forbidden, invalid, wrongStatus } = require("./dayErrors");
const AppError = require("../utils/AppError");
const { requireCompanyId } = require("./companyContext");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { DAY_STATUSES } = require("../constants/dayRules");

// A reviewer (the person's manager chain, the Company Admin or the Super Admin) approves a
// sent day, sends it back with a note, or unlocks a day that was not sent in time.

const MAX_BULK = 100;

async function reviewableDay(user, id, companyId) {
  const found = await viewableDay(user, id, companyId);
  if (found.row.user_id === user.id) throw forbidden("You cannot review your own daily report.");
  if (!found.access.mayReview) throw forbidden("You cannot review this daily report.");
  return found;
}

const DECISIONS = Object.freeze({
  APPROVE: { status: DAY_STATUSES.APPROVED, event: AUDIT_EVENTS.DAY_APPROVED },
  SEND_BACK: { status: DAY_STATUSES.SENT_BACK, event: AUDIT_EVENTS.DAY_SENT_BACK },
});

// context: { user, ip, userAgent }; body: { decision, note?, companyId? }.
async function review(context, id, body) {
  const decision = DECISIONS[body.decision];
  const note = body.note ? body.note.trim() : null;
  if (body.decision === "SEND_BACK" && !note) throw invalid("Add a note saying what to fix.");
  const { ctx, row } = await reviewableDay(context.user, id, body.companyId);
  if (row.status !== DAY_STATUSES.SUBMITTED) {
    throw wrongStatus("Only a daily report waiting for review can be approved or sent back.");
  }
  await lockedUpdate(ctx, row, (tx) => workDayRepository.update(tx, ctx.companyId, id, {
    status: decision.status, reviewedBy: context.user.id, reviewedAt: "NOW", reviewNote: note,
  }, context.user.id));
  const after = await reload(ctx, context.user, id, true);
  await auditDay(context, decision.event, {
    ctx, id, before: { status: row.status }, after: { status: after.status, note },
  });
  return after;
}

// Approves each day it can; the others are skipped with the reason.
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

// A locked day (not sent in time) can be sent again for sendWithinDays days.
async function unlock(context, id, companyId) {
  const { ctx, row } = await reviewableDay(context.user, id, companyId);
  if (!isLocked(dayFacts(row), ctx.rules, ctx.today, ctx.timeZone)) {
    throw wrongStatus("This day is not locked.");
  }
  await lockedUpdate(ctx, row, (tx) => workDayRepository.update(tx, ctx.companyId, id, {
    unlockedBy: context.user.id, unlockedAt: "NOW",
  }, context.user.id));
  const after = await reload(ctx, context.user, id, true);
  await auditDay(context, AUDIT_EVENTS.DAY_UNLOCKED, {
    ctx, id, before: { locked: true }, after: { locked: after.locked, unlockedAt: new Date() },
  });
  return after;
}

module.exports = {
  review, approveMany, unlock, MAX_BULK,
};
