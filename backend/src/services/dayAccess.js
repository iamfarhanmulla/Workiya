// Whose work days and attendance a person reaches, from Role access (DAILY_REPORTS /
// ATTENDANCE): their own (OWN), their team below them in "Reports to" (TEAM) or the whole
// company (COMPANY; Company Admin and Super Admin). Reviewers are the person's manager
// chain, the Company Admin or the Super Admin, never the person themselves.
const workDayRepository = require("../repositories/workDay.repository");
const { can, scopeOf, SCOPES } = require("./access");
const { dayContext } = require("./dayContext");
const { requireCompanyId } = require("./companyContext");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");

const MODULE = "DAILY_REPORTS";

function peopleScope(user, companyId, moduleKey = MODULE) {
  const scope = scopeOf(user, moduleKey);
  return {
    companyId,
    viewerId: user.id,
    teamManagerId: scope === SCOPES.TEAM ? user.id : null,
    ownUserId: scope === SCOPES.OWN ? user.id : null,
  };
}

// SQL predicate on a users.id column for lists of other people: OWN -> only themselves;
// TEAM -> everyone below them; COMPANY -> everyone but themselves. Adds its values to params.
function othersSql(scope, column, params) {
  if (scope.ownUserId) {
    Object.assign(params, { scopeOwnId: scope.ownUserId });
    return `${column} = @scopeOwnId`;
  }
  if (scope.teamManagerId) {
    Object.assign(params, { teamManagerId: scope.teamManagerId, teamCompanyId: scope.companyId });
    return `${column} IN (SELECT user_id FROM user_team(@teamCompanyId::int,`
      + " @teamManagerId::int))";
  }
  Object.assign(params, { scopeViewerId: scope.viewerId });
  return `${column} <> @scopeViewerId`;
}

// Whether the viewer reaches this person (not themselves).
async function reaches(user, companyId, userId, moduleKey = MODULE) {
  if (user.id === userId) return false;
  const scope = scopeOf(user, moduleKey);
  if (scope === SCOPES.COMPANY) return true;
  if (scope === SCOPES.TEAM) return workDayRepository.inTeam(companyId, user.id, userId);
  return false;
}

function notFound() {
  return new AppError(404, ERROR_CODES.NOT_FOUND, "Daily report not found.");
}

// { canView, mayReview } for one day's owner.
async function accessTo(user, companyId, ownerId) {
  if (user.id === ownerId) return { canView: true, mayReview: false };
  const reached = await reaches(user, companyId, ownerId);
  return { canView: reached, mayReview: reached && can(user, MODULE, "APPROVE") };
}

// A day the viewer may see, with the company context and their access; 404 otherwise. A
// Super Admin must name the company (400 COMPANY_REQUIRED without).
async function viewableDay(user, id, requestedCompanyId) {
  const companyId = requireCompanyId(user, requestedCompanyId);
  const ctx = await dayContext(companyId);
  const row = await workDayRepository.findById(companyId, id, ctx.stats);
  if (!row) throw notFound();
  const access = await accessTo(user, companyId, row.user_id);
  if (!access.canView) throw notFound();
  return { ctx, row, access };
}

module.exports = {
  MODULE, peopleScope, othersSql, reaches, accessTo, notFound, viewableDay,
};
