// Who may ask for client changes and who decides them, from the company's rules and Role
// access (CLIENT_CHANGES). approver MANAGER: anyone above the requester in "Reports to"
// (TEAM scope through user_team()), a Manager given company scope, or an admin. approver
// ADMINS: only the Company Admin and the Super Admin. Nobody decides their own request.
const workDayRepository = require("../repositories/workDay.repository");
const { can, scopeOf, SCOPES } = require("./access");
const { changeError } = require("./clientChangeErrors");
const { ROLES } = require("../constants/roles");
const { APPROVERS, REQUEST_TYPES } = require("../constants/clientChanges");

const MODULE = "CLIENT_CHANGES";

const isAdmin = (user) => [ROLES.ADMIN, ROLES.SUPER_ADMIN].includes(user && user.roleCode);

const ALLOWED_BY = Object.freeze({
  [REQUEST_TYPES.NEW]: ["allowAdd", "Asking to add clients is switched off."],
  [REQUEST_TYPES.EDIT]: ["allowEdit", "Asking to change clients is switched off."],
  [REQUEST_TYPES.REMOVE]: ["allowRemove", "Asking to remove clients is switched off."],
  [REQUEST_TYPES.LOCATION]: ["allowTag", "Tagging client locations is switched off."],
});

// Refuses a request the rules do not allow (admins change clients directly, so only the
// request type is checked for them).
function assertCanAsk(user, rules, type) {
  if (!isAdmin(user) && !rules.enabled) throw changeError("CLIENT_CHANGES_OFF");
  const [flag, message] = ALLOWED_BY[type];
  if (!rules[flag]) throw changeError("CLIENT_CHANGES_OFF", message);
}

// Whether a Manager's direct client edits must go through a request instead.
function needsApproval(user, rules) {
  return Boolean(user && user.roleCode === ROLES.MANAGER && rules.enabled
    && rules.managerChangesNeedApproval);
}

// Whose requests the person decides, as a repository filter; null = nobody.
// -> { exceptUserId } (everyone else) | { teamManagerId, exceptUserId } (their team).
function queueScope(user, rules) {
  if (isAdmin(user)) return { exceptUserId: user.id };
  if (rules.approver === APPROVERS.ADMINS || !can(user, MODULE, "APPROVE")) return null;
  const scope = scopeOf(user, MODULE);
  if (scope === SCOPES.COMPANY) return { exceptUserId: user.id };
  if (scope === SCOPES.TEAM) return { teamManagerId: user.id, exceptUserId: user.id };
  return null;
}

// Whether the person decides a request of requesterId.
async function mayDecide(user, companyId, requesterId, rules) {
  if (!user || user.id === requesterId) return false;
  const scope = queueScope(user, rules);
  if (!scope) return false;
  if (!scope.teamManagerId) return true;
  return workDayRepository.inTeam(companyId, user.id, requesterId);
}

module.exports = {
  MODULE, isAdmin, assertCanAsk, needsApproval, queueScope, mayDecide,
};
