// Plans: what a company starts with (modules, user limit) and its price per user. The price
// is shown only; there is no billing yet. Editing a plan changes new companies and companies
// moved or reset to it, never a running company's modules.
const db = require("../config/db");
const planRepository = require("../repositories/plan.repository");
const auditService = require("./audit.service");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { OPTIONAL_KEYS } = require("../constants/modules");
const { isUniqueViolation } = require("../config/dbErrors");

const ENTITY = "Plan";

function toDto(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description ?? null,
    pricePerUser: row.pricePerUser === null ? null : Number(row.pricePerUser),
    currency: row.currency,
    userLimit: row.userLimit ?? null,
    isActive: Boolean(row.isActive),
    modules: OPTIONAL_KEYS.filter((key) => row.modules.includes(key)),
    ...(row.companyCount === undefined ? {} : { companyCount: row.companyCount }),
  };
}

function audit(ctx, eventType, entityId, oldValue, newValue) {
  return auditService.log({
    eventType,
    entityType: ENTITY,
    entityId,
    performedBy: ctx.userId,
    oldValue,
    newValue,
    ipAddress: ctx.ip,
    userAgent: ctx.userAgent,
  });
}

// Plan names are unique (ux_plans_name).
async function uniqueName(work) {
  try {
    return await work();
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError(409, ERROR_CODES.CONFLICT, "Another plan already has this name.");
    }
    throw err;
  }
}

function checkModules(modules) {
  const wrong = modules.find((key) => !OPTIONAL_KEYS.includes(key));
  if (wrong) throw new AppError(400, ERROR_CODES.VALIDATION_FAILED, `Unknown module ${wrong}.`);
  return [...new Set(modules)];
}

// "Growth Plus" -> "GROWTH_PLUS"; a taken code gets _2, _3 ...
async function freeCode(name, tx) {
  const base = name.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "")
    .replace(/^(\d)/, "P_$1")
    .slice(0, 26) || "PLAN";
  const tryCode = async (n) => {
    const code = n === 1 ? base : `${base}_${n}`;
    return (await planRepository.codeInUse(code, tx)) ? tryCode(n + 1) : code;
  };
  return tryCode(1);
}

const fieldsOf = (body) => ({
  name: body.name.trim(),
  description: body.description?.trim() || null,
  pricePerUser: body.pricePerUser ?? null,
  userLimit: body.userLimit ?? null,
});

async function list() {
  return (await planRepository.list()).map(toDto);
}

// body: { name, description?, pricePerUser?, userLimit?, modules: [] }
async function create(ctx, body) {
  const modules = checkModules(body.modules);
  const plan = await uniqueName(() => db.withTransaction(async (tx) => {
    const code = await freeCode(body.name, tx);
    const id = await planRepository.insert({ ...fieldsOf(body), code }, ctx.userId, tx);
    await planRepository.replaceModules(id, modules, ctx.userId, tx);
    return toDto(await planRepository.findById(id, tx));
  }));
  await audit(ctx, AUDIT_EVENTS.PLAN_CREATED, plan.id, null, plan);
  return plan;
}

async function update(ctx, id, body) {
  const modules = checkModules(body.modules);
  const result = await uniqueName(() => db.withTransaction(async (tx) => {
    const row = await planRepository.findById(id, tx);
    if (!row) throw new AppError(404, ERROR_CODES.NOT_FOUND, "Plan not found.");
    const before = toDto(row);
    await planRepository.update(id, {
      ...fieldsOf(body), isActive: body.isActive ?? before.isActive,
    }, ctx.userId, tx);
    await planRepository.replaceModules(id, modules, ctx.userId, tx);
    return { before, after: toDto(await planRepository.findById(id, tx)) };
  }));
  await audit(ctx, AUDIT_EVENTS.PLAN_UPDATED, id, result.before, result.after);
  return result.after;
}

module.exports = { list, create, update };
