// What a signed-in person may do: can(user, module, action) and whose data (scopeOf). The
// loadAccess middleware puts the company's Manager / Employee rows on req.user.access once per
// request; without them (scripts, jobs, unit tests) the defaults apply, which are the rules the
// app had before Role access. Everything here is synchronous.
const { ROLES } = require("../constants/roles");
const {
  ACTIONS, SCOPES, PERMISSION_MODULES, DEFAULT_ACCESS,
} = require("../constants/permissions");

const FULL_ROLES = new Set([ROLES.SUPER_ADMIN, ROLES.ADMIN]);
const NONE = Object.freeze({ actions: Object.freeze([]), scope: SCOPES.OWN });

const moduleOf = (key) => PERMISSION_MODULES.find((m) => m.key === key);

// The scope a role may have in a module (the role's first choice when it was not allowed).
function allowedScope(module, role, scope) {
  if (!module.scopes) return SCOPES.COMPANY;
  const choices = module.scopes[role] || [];
  return choices.includes(scope) ? scope : (choices[0] ?? SCOPES.OWN);
}

// One module's access from a stored row: actions limited to the module's, none at all for a
// role that cannot have the module, scope limited to the role's choices.
function cleanRow(module, role, row) {
  if (module.scopes && !module.scopes[role]) return NONE;
  const actions = module.actions.filter((a) => (row.actions || []).includes(a));
  const scope = allowedScope(module, role, row.scope);
  return Object.freeze({ actions: Object.freeze(actions), scope });
}

// The access map of a role in a company: defaults, replaced by the company's stored rows.
// rows: [{ moduleKey, actions, scope }].
function mergeAccess(role, rows = []) {
  const defaults = DEFAULT_ACCESS[role];
  if (!defaults) return null;
  const stored = new Map((rows || []).map((r) => [r.moduleKey, r]));
  return Object.freeze(Object.fromEntries(PERMISSION_MODULES.map((m) => [
    m.key, stored.has(m.key) ? cleanRow(m, role, stored.get(m.key)) : defaults[m.key],
  ])));
}

function moduleAccess(user, moduleKey) {
  if (!user) return NONE;
  const map = user.access || DEFAULT_ACCESS[user.roleCode];
  return (map && map[moduleKey]) || NONE;
}

// Whether the person may take the action in the module. Super Admin and Company Admin: always.
function can(user, moduleKey, action) {
  if (!user) return false;
  if (FULL_ROLES.has(user.roleCode)) return true;
  if (!moduleOf(moduleKey)) return false;
  return moduleAccess(user, moduleKey).actions.includes(action);
}

// Whose data the person reaches in the module: OWN, TEAM or COMPANY.
function scopeOf(user, moduleKey) {
  if (!user || FULL_ROLES.has(user.roleCode)) return SCOPES.COMPANY;
  return moduleAccess(user, moduleKey).scope;
}

module.exports = {
  ACTIONS, SCOPES, can, scopeOf, mergeAccess, allowedScope,
};
