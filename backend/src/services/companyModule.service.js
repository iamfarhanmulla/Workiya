// What each company can use (its modules) and its plan. A module is on when the company's own
// row says so, else when its plan includes it; core modules are always on. Territory and Team
// levels live in the companies.feature_* columns the rest of the app already reads.
const db = require("../config/db");
const companyModuleRepository = require("../repositories/companyModule.repository");
const planRepository = require("../repositories/plan.repository");
const companySetupService = require("./companySetup.service");
const auditService = require("./audit.service");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { MODULES, OPTIONAL_MODULES, OPTIONAL_KEYS } = require("../constants/modules");

const ENTITY = "CompanyModules";
const FEATURE_COLUMNS = Object.freeze({
  territory: "featureTerritory", teamLevels: "featureTeamLevels",
});
const STORED_MODULES = Object.freeze(OPTIONAL_MODULES.filter((m) => !m.feature));
const FEATURE_MODULES = Object.freeze(OPTIONAL_MODULES.filter((m) => m.feature));

const notFound = () => new AppError(404, ERROR_CODES.NOT_FOUND, "Company not found.");
const invalid = (message) => new AppError(400, ERROR_CODES.VALIDATION_FAILED, message);

async function loadState(companyId, tx = db) {
  const state = await companyModuleRepository.loadState(companyId, tx);
  if (!state) throw notFound();
  return state;
}

// { MODULE_KEY: boolean } for every optional module.
function enabledMap(state) {
  const inPlan = new Set(state.planModules);
  return Object.fromEntries(OPTIONAL_MODULES.map((m) => {
    if (m.feature) return [m.key, Boolean(state[FEATURE_COLUMNS[m.feature]])];
    const choice = state.choices[m.key];
    return [m.key, typeof choice === "boolean" ? choice : inPlan.has(m.key)];
  }));
}

function planOf(state) {
  return {
    code: state.planCode,
    name: state.planName ?? state.planCode,
    description: state.planDescription ?? null,
    pricePerUser: state.planPricePerUser === null ? null : Number(state.planPricePerUser),
    userLimit: state.planUserLimit ?? null,
    modules: state.planModules,
  };
}

function toDto(state) {
  const enabled = enabledMap(state);
  const inPlan = new Set(state.planModules);
  return {
    plan: planOf(state),
    modules: MODULES.map((m) => ({
      key: m.key,
      name: m.name,
      description: m.description,
      group: m.group,
      core: Boolean(m.core),
      comingSoon: Boolean(m.comingSoon),
      inPlan: Boolean(m.core) || inPlan.has(m.key),
      enabled: Boolean(m.core) || enabled[m.key],
    })),
  };
}

// The Super Admin's view of a company's modules.
async function getCompanyModules(companyId) {
  return toDto(await loadState(companyId));
}

// Keys of every module the company can use (core ones included), for the app's menu.
async function enabledKeys(companyId) {
  const enabled = enabledMap(await loadState(companyId));
  return [
    ...MODULES.filter((m) => m.core).map((m) => m.key),
    ...OPTIONAL_KEYS.filter((key) => enabled[key]),
  ];
}

// Every company's switched-on optional modules: Map companyId -> [keys].
async function enabledByCompany() {
  const states = await companyModuleRepository.loadAllStates();
  return new Map(states.map((state) => {
    const enabled = enabledMap(state);
    return [state.companyId, OPTIONAL_KEYS.filter((key) => enabled[key])];
  }));
}

async function isEnabled(companyId, key) {
  const module = MODULES.find((m) => m.key === key);
  if (!module) return false;
  if (module.core) return true;
  const state = await companyModuleRepository.loadState(companyId);
  return Boolean(state) && enabledMap(state)[key];
}

// Writes the wanted modules: company_modules rows for stored ones, feature columns for
// Territory and Team levels (switching territory on hands out clients by area).
async function write(ctx, wanted, before, tx) {
  const stored = Object.fromEntries(STORED_MODULES
    .filter((m) => m.key in wanted).map((m) => [m.key, wanted[m.key]]));
  await companyModuleRepository.saveChoices(ctx.companyId, stored, ctx.userId, tx);
  const features = Object.fromEntries(FEATURE_MODULES
    .filter((m) => m.key in wanted && wanted[m.key] !== before[m.key])
    .map((m) => [m.feature, wanted[m.key]]));
  if (Object.keys(features).length > 0) {
    await companySetupService.writeFeatures(ctx, features, before.TERRITORY, tx);
  }
}

function audit(ctx, eventType, oldValue, newValue) {
  return auditService.log({
    eventType,
    entityType: ENTITY,
    entityId: ctx.companyId,
    companyId: ctx.companyId,
    performedBy: ctx.userId,
    oldValue,
    newValue,
    ipAddress: ctx.ip,
    userAgent: ctx.userAgent,
  });
}

const planModulesMap = (planModules) => {
  const inPlan = new Set(planModules);
  return Object.fromEntries(OPTIONAL_KEYS.map((key) => [key, inPlan.has(key)]));
};

// changes: { MODULE_KEY: boolean } for optional modules. Returns the new view.
async function saveModules(ctx, changes) {
  const keys = Object.keys(changes);
  const wrong = keys.find((key) => !OPTIONAL_KEYS.includes(key));
  if (wrong) throw invalid(`${wrong} cannot be switched on or off.`);
  const result = await db.withTransaction(async (tx) => {
    const before = enabledMap(await loadState(ctx.companyId, tx));
    await write(ctx, changes, before, tx);
    return { before, after: enabledMap(await loadState(ctx.companyId, tx)) };
  });
  await audit(ctx, AUDIT_EVENTS.COMPANY_MODULES_CHANGED, result.before, result.after);
  return getCompanyModules(ctx.companyId);
}

// Puts every optional module back to what the company's plan includes.
async function resetToPlan(ctx) {
  const result = await db.withTransaction(async (tx) => {
    const state = await loadState(ctx.companyId, tx);
    const before = enabledMap(state);
    await write(ctx, planModulesMap(state.planModules), before, tx);
    return { before, after: enabledMap(await loadState(ctx.companyId, tx)) };
  });
  await audit(ctx, AUDIT_EVENTS.COMPANY_MODULES_RESET, result.before, result.after);
  return getCompanyModules(ctx.companyId);
}

async function findPlan(code, tx = db) {
  const plan = await planRepository.findByCode(code, tx);
  if (!plan) throw invalid("Unknown plan.");
  return plan;
}

// Moves the company to another plan; its modules become the new plan's.
async function changePlan(ctx, planCode) {
  const result = await db.withTransaction(async (tx) => {
    const plan = await findPlan(planCode, tx);
    const state = await loadState(ctx.companyId, tx);
    const before = { plan: state.planCode, modules: enabledMap(state) };
    await companyModuleRepository.setPlan(ctx.companyId, plan.code, ctx.userId, tx);
    await write(ctx, planModulesMap(plan.modules), before.modules, tx);
    const after = { plan: plan.code, modules: enabledMap(await loadState(ctx.companyId, tx)) };
    return { before, after };
  });
  await audit(ctx, AUDIT_EVENTS.COMPANY_PLAN_CHANGED, result.before, result.after);
  return getCompanyModules(ctx.companyId);
}

// A new company gets its plan's modules (no audit entry: adding the company is logged).
// Territory and Team levels are only switched off here when the plan lacks them; the
// industry template decides whether they start on.
async function startFromPlan(ctx, planCode) {
  const plan = await findPlan(planCode);
  const wanted = planModulesMap(plan.modules);
  await db.withTransaction(async (tx) => {
    const stored = Object.fromEntries(STORED_MODULES.map((m) => [m.key, wanted[m.key]]));
    await companyModuleRepository.saveChoices(ctx.companyId, stored, ctx.userId, tx);
  });
  return Object.fromEntries(FEATURE_MODULES
    .filter((m) => !wanted[m.key]).map((m) => [m.feature, false]));
}

module.exports = {
  getCompanyModules,
  enabledKeys,
  enabledByCompany,
  isEnabled,
  saveModules,
  resetToPlan,
  changePlan,
  startFromPlan,
  findPlan,
};
