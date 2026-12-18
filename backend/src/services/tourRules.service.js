// Settings -> monthly plans: the company's plan rules and the lists they point at.
const db = require("../config/db");
const tourRulesRepository = require("../repositories/tourRules.repository");
const { tourRules } = require("./tourProgramPlan");
const { audit } = require("./settings.service");
const { invalid } = require("./tourErrors");
const { AUDIT_EVENTS } = require("../constants/auditEvents");

function toCategory(row) {
  return {
    id: row.id,
    name: row.name,
    clientType: { code: row.type_code, singular: row.type_singular, plural: row.type_plural },
  };
}

async function getSettings(companyId) {
  const [rules, categories, activityTypes] = await Promise.all([
    tourRules(companyId),
    tourRulesRepository.listCategories(companyId),
    tourRulesRepository.listActivityTypes(companyId),
  ]);
  return {
    rules,
    categories: categories.map(toCategory),
    activityTypes: activityTypes.map((t) => ({ id: t.id, name: t.name })),
  };
}

function checkRules(rules, settings) {
  if (rules.minVisitsPerDay > rules.maxVisitsPerDay) {
    throw invalid("The fewest visits a day cannot be more than the most visits a day.");
  }
  const categoryIds = new Set(settings.categories.map((c) => c.id));
  if (rules.topCategoryIds.some((id) => !categoryIds.has(id))) {
    throw invalid("Top categories must be categories of your company.");
  }
  if (rules.activityTypeId && !settings.activityTypes.some((t) => t.id === rules.activityTypeId)) {
    throw invalid("Choose one of your company's active visit types.");
  }
}

// ctx: { companyId, userId, ip, userAgent }; rules: the full Rules shape.
async function saveSettings(ctx, rules) {
  const before = await getSettings(ctx.companyId);
  const clean = { ...rules, topCategoryIds: [...new Set(rules.topCategoryIds)] };
  checkRules(clean, before);
  await db.withTransaction((tx) => tourRulesRepository.saveRules(
    tx,
    ctx.companyId,
    clean,
    ctx.userId,
  ));
  const after = await getSettings(ctx.companyId);
  await audit(
    ctx,
    AUDIT_EVENTS.TOUR_RULES_UPDATED,
    "TOUR_PROGRAM_RULES",
    ctx.companyId,
    before.rules,
    after.rules,
  );
  return after;
}

module.exports = { getSettings, saveSettings, checkRules };
