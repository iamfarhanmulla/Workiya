const visitPlanRepository = require("../repositories/visitPlan.repository");
const dayRulesService = require("./dayRules.service");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");

// What every daily report action needs about the company: its time zone, today's date there
// and its rules. stats: the values the day queries bind (far visit distance).
async function dayContext(companyId) {
  const [clock, rules] = await Promise.all([
    visitPlanRepository.companyClock(companyId),
    dayRulesService.getRules(companyId),
  ]);
  if (!clock) throw new AppError(404, ERROR_CODES.NOT_FOUND, "Company not found.");
  return {
    companyId,
    timeZone: clock.time_zone,
    today: clock.today,
    rules,
    stats: { farMeters: rules.farVisitMeters },
  };
}

// ctx for toWorkDayDto.
function viewOf(ctx, user, mayReview = false) {
  return {
    viewerId: user.id, rules: ctx.rules, today: ctx.today, mayReview,
  };
}

module.exports = { dayContext, viewOf };
