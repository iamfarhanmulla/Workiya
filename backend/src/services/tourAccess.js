// Who reaches whose monthly plan, from Role access (TOUR_PROGRAMS): the person themselves,
// their manager chain (TEAM scope through user_team()), the whole company (COMPANY: Company
// Admin, Super Admin with a company picked, or a Manager given company scope). Reviewers need
// APPROVE and never review their own plan.
const workDayRepository = require("../repositories/workDay.repository");
const tourPlanData = require("../repositories/tourPlanData.repository");
const { can, scopeOf, SCOPES } = require("./access");

const MODULE = "TOUR_PROGRAMS";

// The people a reviewer looks at, as a tourPlanData.people() scope; null = nobody (OWN).
function reviewScope(user) {
  const scope = scopeOf(user, MODULE);
  if (scope === SCOPES.TEAM) return { teamManagerId: user.id };
  if (scope === SCOPES.COMPANY) return { exceptUserId: user.id };
  return null;
}

async function peopleInScope(user, companyId) {
  const scope = reviewScope(user);
  return scope ? tourPlanData.people(companyId, scope) : [];
}

// Whether the viewer reaches this person (never themselves).
async function reaches(user, companyId, userId) {
  if (user.id === userId) return false;
  const scope = scopeOf(user, MODULE);
  if (scope === SCOPES.COMPANY) return true;
  if (scope === SCOPES.TEAM) return workDayRepository.inTeam(companyId, user.id, userId);
  return false;
}

// { canView, mayReview } for one plan's owner.
async function accessTo(user, companyId, ownerId) {
  if (user.id === ownerId) return { canView: true, mayReview: false, isOwner: true };
  const reached = await reaches(user, companyId, ownerId);
  return {
    canView: reached && (can(user, MODULE, "VIEW") || can(user, MODULE, "APPROVE")),
    mayReview: reached && can(user, MODULE, "APPROVE"),
    isOwner: false,
  };
}

module.exports = {
  MODULE, reviewScope, peopleInScope, reaches, accessTo,
};
