// What every monthly plan action needs about the company: time zone, today's date there, the
// plan rules, the week off (daily report rules) and the active day types.
const visitPlanRepository = require("../repositories/visitPlan.repository");
const dayRulesService = require("./dayRules.service");
const { tourRules } = require("./tourProgramPlan");
const { notFound } = require("./tourErrors");

async function tourContext(companyId) {
  const [clock, rules, dayRules, catalog] = await Promise.all([
    visitPlanRepository.companyClock(companyId),
    tourRules(companyId),
    dayRulesService.getRules(companyId),
    dayRulesService.catalog(companyId),
  ]);
  if (!clock) throw notFound("Company not found.");
  return {
    companyId,
    timeZone: clock.time_zone,
    today: clock.today,
    rules,
    weekOff: dayRules.weekOff,
    dayTypes: catalog.dayTypes,
  };
}

// Day types a person may plan with: active and shown to people.
function plannableDayTypes(ctx) {
  return ctx.dayTypes.filter((t) => t.shownToReps);
}

// The type auto-fill uses: the built-in FIELD, else the first type with visits.
function fieldDayType(ctx) {
  const types = plannableDayTypes(ctx).filter((t) => t.visitsExpected);
  return types.find((t) => t.code === "FIELD") || types[0] || null;
}

module.exports = { tourContext, plannableDayTypes, fieldDayType };
