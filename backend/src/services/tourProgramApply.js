// An approved monthly plan makes the planned visits (activities, source PLAN), so daily
// reports and Team today read it as the day's plan. Runs inside the caller's transaction.
const tourRulesRepository = require("../repositories/tourRules.repository");
const tourProgramRepository = require("../repositories/tourProgram.repository");
const tourActivities = require("../repositories/tourActivities.repository");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");

// The visit type for planned visits: the rule's (when still active), else the company's first
// active type; null when the company does not create planned visits.
async function activityTypeFor(ctx) {
  if (!ctx.rules.createPlannedVisits) return null;
  const types = await tourRulesRepository.listActivityTypes(ctx.companyId);
  const chosen = types.find((t) => t.id === ctx.rules.activityTypeId) || types[0];
  if (!chosen) {
    const message = "Create a visit type in Settings first.";
    throw new AppError(409, ERROR_CODES.VALIDATION_FAILED, message);
  }
  return chosen.id;
}

// On approval: a visit for every planned client from today on, and the person's other Pending
// planned visits of the month (from "Generate plan") cancelled. planMonth = 'YYYY-MM-01'.
async function applyApproval(tx, ctx, {
  programId, userId, planMonth, actorId, activityTypeId,
}) {
  if (!activityTypeId) return { created: 0, cancelled: 0 };
  const dayIds = await tourProgramRepository.dayIdsOf(tx, ctx.companyId, programId);
  const created = await tourActivities.insertForDays(tx, {
    companyId: ctx.companyId,
    dayIds,
    today: ctx.today,
    timeZone: ctx.timeZone,
    activityTypeId,
    actorId,
  });
  const cancelled = await tourActivities.cancelUnlinked(tx, {
    companyId: ctx.companyId,
    userId,
    planMonth,
    today: ctx.today,
    timeZone: ctx.timeZone,
    actorId,
  });
  return { created: created.length, cancelled: cancelled.length };
}

// After days of an approved plan changed: Pending visits of clients no longer on the day are
// cancelled, new clients get a visit.
async function syncDays(tx, ctx, { dayIds, actorId, activityTypeId }) {
  if (!activityTypeId || dayIds.length === 0) return { created: 0, cancelled: 0 };
  const cancelled = await tourActivities.cancelRemoved(tx, {
    companyId: ctx.companyId, dayIds, actorId,
  });
  const created = await tourActivities.insertForDays(tx, {
    companyId: ctx.companyId,
    dayIds,
    today: ctx.today,
    timeZone: ctx.timeZone,
    activityTypeId,
    actorId,
  });
  return { created: created.length, cancelled: cancelled.length };
}

module.exports = { activityTypeFor, applyApproval, syncDays };
