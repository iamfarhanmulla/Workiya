const { ROLES } = require("../constants/roles");
const { SCOPES, scopeOf } = require("./access");

const MATCH_ALL = "TRUE";

function toId(value) {
  return value === undefined || value === null || value === "" ? null : Number(value);
}

function isSuperAdmin(user) {
  return Boolean(user) && user.roleCode === ROLES.SUPER_ADMIN;
}

// SUPER_ADMIN may choose any company, or none. Everyone else is pinned to their own company:
// an empty value defaults to it, and a different company is refused.
function resolveCompanyId(user, requestedCompanyId) {
  const requested = toId(requestedCompanyId);
  if (isSuperAdmin(user)) {
    return { allowed: true, companyId: requested };
  }
  const own = toId(user.companyId);
  if (requested !== null && requested !== own) {
    return { allowed: false, companyId: null };
  }
  return { allowed: true, companyId: own };
}

// The helpers below return a SQL predicate built only from code-defined text and add the
// values it references to `params` (named "@" parameters for config/db.query).

// Limits rows to the caller's company. A caller without a company binds NULL: matches nothing.
function companyFilter(user, column, params) {
  if (isSuperAdmin(user)) {
    return MATCH_ALL;
  }
  Object.assign(params, { scopeCompanyId: toId(user.companyId) });
  return `${column} = @scopeCompanyId`;
}

// users rows the caller may read or change: their own company, and never a SUPER_ADMIN.
function manageableUserFilter(user, params, prefix = "") {
  if (isSuperAdmin(user)) {
    return MATCH_ALL;
  }
  Object.assign(params, {
    scopeCompanyId: toId(user.companyId),
    superAdminCode: ROLES.SUPER_ADMIN,
  });
  return `${prefix}company_id = @scopeCompanyId`
    + ` AND ${prefix}role_id NOT IN (SELECT id FROM roles WHERE code = @superAdminCode)`;
}

// users rows holding one role, looked up by roles.code rather than a hard-coded id.
function roleFilter(roleCode, params, prefix = "") {
  Object.assign(params, { roleCode });
  return `${prefix}role_id IN (SELECT id FROM roles WHERE code = @roleCode)`;
}

// Someone whose access to a module is TEAM works with their team only: themselves and
// everyone below them in "Reports to" (user_team, any depth). Returns their id, or null when
// there is no team limit. moduleKey: constants/permissions (CLIENTS, VISITS, PEOPLE ...).
function teamManagerId(user, moduleKey) {
  return user && scopeOf(user, moduleKey) === SCOPES.TEAM ? toId(user.id) : null;
}

// Someone whose access to a module is OWN sees only their own records. Returns their id, or
// null when they reach more than their own.
function ownUserId(user, moduleKey) {
  return user && scopeOf(user, moduleKey) === SCOPES.OWN ? toId(user.id) : null;
}

// SQL: `column` (a users.id) is the manager or in their team. Matches every row when
// @teamManagerId is NULL. The caller binds @teamManagerId and the company parameter.
function teamSql(column, companyParam = "teamCompanyId") {
  return `(@teamManagerId::int IS NULL OR ${column} = @teamManagerId::int`
    + ` OR ${column} IN (SELECT user_id FROM user_team(@${companyParam}::int,`
    + " @teamManagerId::int)))";
}

// Limits `column` to the caller's team when their access to the module is TEAM; adds its
// values to params.
function teamFilter(user, moduleKey, column, params) {
  const managerId = teamManagerId(user, moduleKey);
  if (managerId === null) return MATCH_ALL;
  Object.assign(params, { teamManagerId: managerId, teamCompanyId: toId(user.companyId) });
  return teamSql(column);
}

module.exports = {
  toId,
  isSuperAdmin,
  resolveCompanyId,
  companyFilter,
  manageableUserFilter,
  roleFilter,
  teamManagerId,
  ownUserId,
  teamSql,
  teamFilter,
};
