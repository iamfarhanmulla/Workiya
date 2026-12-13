// A person's own signed-in browsers, and signing out everywhere else. Only reachable under
// /auth, where the browser sends its refresh cookie (that is how "this browser" is known).
const systemRepository = require("../repositories/system.repository");
const auditService = require("./audit.service");
const { hashRefreshToken } = require("./token.service");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");

const hashOf = (refreshToken) => (refreshToken ? hashRefreshToken(refreshToken) : null);

// While viewing as an admin, these would show or end the admin's sessions: refused.
function ownUser(user) {
  if (user.viewAs) {
    throw new AppError(403, ERROR_CODES.VIEW_AS_READ_ONLY, "Not while viewing as an admin.");
  }
  return user;
}

async function list(user, refreshToken) {
  return systemRepository.sessions(ownUser(user).id, hashOf(refreshToken));
}

// ctx: { ip, userAgent }. Returns how many other sessions ended.
async function revokeOthers(user, refreshToken, ctx) {
  const ended = await systemRepository.revokeOtherSessions(ownUser(user).id, hashOf(refreshToken));
  await auditService.log({
    eventType: AUDIT_EVENTS.AUTH_SESSIONS_REVOKED,
    entityType: "User",
    entityId: user.id,
    companyId: user.companyId ?? null,
    performedBy: user.id,
    newValue: { ended },
    ipAddress: ctx.ip,
    userAgent: ctx.userAgent,
  });
  return ended;
}

module.exports = { list, revokeOthers };
