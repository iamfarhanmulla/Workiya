// The Role access screen (WorKiya): a company's Manager and Employee access per module, saved
// as differences from the defaults. Every change is audited; the history tab reads it back.
const db = require("../config/db");
const permissionRepository = require("../repositories/permission.repository");
const companies = require("../repositories/company.repository");
const auditLogRepository = require("../repositories/auditLog.repository");
const companyModuleService = require("./companyModule.service");
const auditService = require("./audit.service");
const { mergeAccess } = require("./access");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { MODULES } = require("../constants/modules");
const {
  PERMISSION_MODULES, DEFAULT_ACCESS, CONFIGURABLE_ROLES,
} = require("../constants/permissions");

const ENTITY = "RolePermissions";
const HISTORY_EVENTS = Object.freeze([
  AUDIT_EVENTS.PERMISSION_CHANGED, AUDIT_EVENTS.PERMISSIONS_RESET, AUDIT_EVENTS.PERMISSIONS_COPIED,
]);
const HISTORY_PAGE = 15;

const invalid = (message) => new AppError(400, ERROR_CODES.VALIDATION_FAILED, message);
const nameOf = (key) => PERMISSION_MODULES.find((m) => m.key === key)?.name
  ?? MODULES.find((m) => m.key === key)?.name ?? key;
const sameAccess = (a, b) => a.scope === b.scope
  && a.actions.length === b.actions.length && a.actions.every((x) => b.actions.includes(x));

function checkRole(role) {
  if (!CONFIGURABLE_ROLES.includes(role)) {
    throw invalid("Only Manager and Employee access can be changed.");
  }
}

async function roleAccess(companyId, role, tx = db) {
  const rows = (await permissionRepository.listForCompany(companyId, tx))
    .filter((r) => r.roleCode === role);
  return mergeAccess(role, rows);
}

// One row of the grid: what can be ticked, what is ticked, whose data, and whether it differs
// from the default. available: false when the role can never have the module.
function gridRow(module, role, access, enabledModules) {
  const scopes = module.scopes ? module.scopes[role] || [] : null;
  const current = access[module.key];
  const defaults = DEFAULT_ACCESS[role][module.key];
  return {
    key: module.key,
    name: nameOf(module.key),
    note: module.note,
    actions: module.actions,
    granted: current.actions,
    scope: module.scopes ? current.scope : null,
    scopeChoices: scopes,
    available: !module.scopes || scopes.length > 0,
    moduleEnabled: enabledModules.includes(module.module || module.key),
    changed: !sameAccess(current, defaults),
    defaults: { actions: defaults.actions, scope: module.scopes ? defaults.scope : null },
  };
}

// The grid of one role in a company.
async function getGrid(companyId, role) {
  checkRole(role);
  const [access, enabledModules] = await Promise.all([
    roleAccess(companyId, role), companyModuleService.enabledKeys(companyId),
  ]);
  return {
    role,
    modules: PERMISSION_MODULES.map((m) => gridRow(m, role, access, enabledModules)),
  };
}

// changes: [{ key, actions, scope }] -> the cleaned access of each, refusing what is not allowed.
function cleanChanges(role, changes) {
  return changes.map((change) => {
    const module = PERMISSION_MODULES.find((m) => m.key === change.key);
    if (!module) throw invalid(`Unknown module ${change.key}.`);
    const scopes = module.scopes ? module.scopes[role] : null;
    if (module.scopes && !scopes) {
      throw invalid(`${nameOf(module.key)} cannot be given to this role.`);
    }
    const wrong = change.actions.find((a) => !module.actions.includes(a));
    if (wrong) throw invalid(`${nameOf(module.key)} has no ${wrong} action.`);
    const scope = scopes ? change.scope : "COMPANY";
    if (scopes && !scopes.includes(scope)) {
      const whose = String(scope).toLowerCase();
      throw invalid(`${nameOf(module.key)} cannot reach ${whose} data for this role.`);
    }
    const actions = module.actions.filter((a) => change.actions.includes(a));
    return { moduleKey: module.key, actions, scope };
  });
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

// Only the modules whose access changed: { role, MODULE: { actions, scope } }.
function difference(role, before, after, keys) {
  const changed = keys.filter((k) => !sameAccess(before[k], after[k]));
  const pick = (map) => ({ role, ...Object.fromEntries(changed.map((k) => [k, map[k]])) });
  return changed.length === 0 ? null : { oldValue: pick(before), newValue: pick(after) };
}

// Saves a role's grid: rows equal to the defaults are removed, the others stored.
async function saveGrid(ctx, role, changes) {
  checkRole(role);
  const rows = cleanChanges(role, changes);
  const defaults = DEFAULT_ACCESS[role];
  const result = await db.withTransaction(async (tx) => {
    const before = await roleAccess(ctx.companyId, role, tx);
    const asDefault = rows.filter((r) => sameAccess(r, defaults[r.moduleKey]));
    const custom = rows.filter((r) => !sameAccess(r, defaults[r.moduleKey]));
    await permissionRepository.resetModules(
      ctx.companyId,
      role,
      asDefault.map((r) => r.moduleKey),
      ctx.userId,
      tx,
    );
    await permissionRepository.saveRows(ctx.companyId, role, custom, ctx.userId, tx);
    const after = await roleAccess(ctx.companyId, role, tx);
    return difference(role, before, after, rows.map((r) => r.moduleKey));
  });
  if (result) await audit(ctx, AUDIT_EVENTS.PERMISSION_CHANGED, result.oldValue, result.newValue);
  return getGrid(ctx.companyId, role);
}

async function resetRole(ctx, role) {
  checkRole(role);
  const before = await roleAccess(ctx.companyId, role);
  await permissionRepository.resetRole(ctx.companyId, role, ctx.userId);
  const keys = PERMISSION_MODULES.map((m) => m.key);
  const change = difference(role, before, DEFAULT_ACCESS[role], keys);
  if (change) await audit(ctx, AUDIT_EVENTS.PERMISSIONS_RESET, change.oldValue, change.newValue);
  return getGrid(ctx.companyId, role);
}

// Gives the company another company's Manager and Employee access (replacing its own).
async function copyFrom(ctx, fromCompanyId) {
  if (Number(fromCompanyId) === Number(ctx.companyId)) {
    throw invalid("Choose another company to copy from.");
  }
  if (!(await companies.exists(fromCompanyId))) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, "The company to copy from was not found.");
  }
  const source = await permissionRepository.listForCompany(fromCompanyId);
  const copyRole = async (role, tx) => {
    await permissionRepository.resetRole(ctx.companyId, role, ctx.userId, tx);
    const rows = source.filter((r) => r.roleCode === role)
      .map((r) => ({ moduleKey: r.moduleKey, actions: r.actions, scope: r.scope }));
    await permissionRepository.saveRows(ctx.companyId, role, rows, ctx.userId, tx);
  };
  // One role after the other on the transaction's single connection.
  await db.withTransaction((tx) => CONFIGURABLE_ROLES.reduce(
    (done, role) => done.then(() => copyRole(role, tx)),
    Promise.resolve(),
  ));
  await audit(ctx, AUDIT_EVENTS.PERMISSIONS_COPIED, null, {
    fromCompanyId: Number(fromCompanyId), rows: source.length,
  });
}

// Who changed Role access in the company, newest first.
async function history(companyId, page = 1) {
  const rows = await auditLogRepository.search(
    { companyId, eventTypes: [...HISTORY_EVENTS] },
    { limit: HISTORY_PAGE, offset: (page - 1) * HISTORY_PAGE },
  );
  return {
    items: rows.map((r) => ({
      id: Number(r.id),
      performedAt: r.performedAt,
      eventType: r.eventType,
      actor: { name: r.actorName ?? "System", role: r.actorRole ?? null },
      oldValue: r.oldValue ?? null,
      newValue: r.newValue ?? null,
    })),
    total: rows[0]?.total ?? 0,
    page,
    pageSize: HISTORY_PAGE,
  };
}

module.exports = {
  getGrid, saveGrid, resetRole, copyFrom, history,
};
