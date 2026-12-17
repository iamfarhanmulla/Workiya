const { verifyAccessToken, verifyViewAsToken } = require("../services/token.service");
const { COOKIE_NAMES, clearViewAsCookie } = require("../utils/authCookies");
const { ERROR_CODES } = require("../constants/errorCodes");
const { ROLES } = require("../constants/roles");
const { fail } = require("../utils/apiResponse");

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// The cid claim: the user's company, null for a Super Admin (who belongs to no company).
function companyIdOf(claims) {
  return claims.cid === undefined || claims.cid === null ? null : Number(claims.cid);
}

// "View as admin": only a Super Admin's own view cookie counts (its act must be them). A bad or
// expired one is dropped and they carry on as themselves.
function viewOf(req, res, user) {
  const token = req.cookies ? req.cookies[COOKIE_NAMES.VIEW_AS] : undefined;
  if (!token || user.roleCode !== ROLES.SUPER_ADMIN) return null;
  try {
    const claims = verifyViewAsToken(token);
    if (Number(claims.act) === user.id) return claims;
  } catch {
    // Expired or not ours: fall through and forget it.
  }
  clearViewAsCookie(res);
  return null;
}

// The person the request acts as: the Company Admin being viewed (with viewAs), else the
// signed-in user.
function viewedAdmin(claims, actor) {
  return {
    id: Number(claims.sub),
    companyId: companyIdOf(claims),
    roleId: claims.rid,
    roleCode: claims.role,
    mustChangePassword: false,
    viewAs: {
      actorId: actor.id,
      actorName: claims.an ?? null,
      adminName: claims.un ?? null,
      companyName: claims.cn ?? null,
      reason: claims.rsn ?? null,
      sessionId: claims.jti,
      expiresAt: new Date(claims.exp * 1000).toISOString(),
    },
  };
}

// allowPasswordChange: also lets in a user who must first replace a password an admin set
// (only for "who am I" and "change password"); everyone else gets 403 until they do.
// allowViewAsWrite: the one change allowed while viewing as an admin (ending the view).
function createAuthenticate({ allowPasswordChange = false, allowViewAsWrite = false } = {}) {
  return function authenticate(req, res, next) {
    const token = req.cookies ? req.cookies[COOKIE_NAMES.ACCESS] : undefined;
    if (!token) {
      return fail(res, 401, ERROR_CODES.AUTH_REQUIRED, "Authentication required.");
    }

    let claims;
    try {
      claims = verifyAccessToken(token);
    } catch (err) {
      if (err.name === "TokenExpiredError") {
        return fail(res, 401, ERROR_CODES.AUTH_TOKEN_EXPIRED, "Session expired.");
      }
      return fail(res, 401, ERROR_CODES.AUTH_INVALID_TOKEN, "Invalid session.");
    }
    req.user = {
      id: Number(claims.sub),
      companyId: companyIdOf(claims),
      roleId: claims.rid,
      roleCode: claims.role,
      mustChangePassword: claims.pwc === true,
    };
    const view = viewOf(req, res, req.user);
    if (view) {
      req.user = viewedAdmin(view, req.user);
      if (!READ_METHODS.has(req.method) && !allowViewAsWrite) {
        return fail(
          res,
          403,
          ERROR_CODES.VIEW_AS_READ_ONLY,
          "You are viewing as this company's admin, read-only. Exit the view to make changes.",
        );
      }
    }
    if (req.user.mustChangePassword && !allowPasswordChange) {
      return fail(
        res,
        403,
        ERROR_CODES.AUTH_PASSWORD_CHANGE_REQUIRED,
        "Choose a new password before you continue.",
      );
    }
    return next();
  };
}

const authenticate = createAuthenticate();
const authenticateForPasswordChange = createAuthenticate({ allowPasswordChange: true });
const authenticateViewAsExit = createAuthenticate({ allowViewAsWrite: true });

module.exports = {
  authenticate, authenticateForPasswordChange, authenticateViewAsExit, companyIdOf,
};
