const { verifyAccessToken } = require("../services/token.service");
const { COOKIE_NAMES } = require("../utils/authCookies");
const { ERROR_CODES } = require("../constants/errorCodes");
const { fail } = require("../utils/apiResponse");

// allowPasswordChange: also lets in a user who must first replace a password an admin set
// (only for "who am I" and "change password"); everyone else gets 403 until they do.
function createAuthenticate({ allowPasswordChange = false } = {}) {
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
      companyId: claims.cid,
      roleId: claims.rid,
      roleCode: claims.role,
      mustChangePassword: claims.pwc === true,
    };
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

module.exports = { authenticate, authenticateForPasswordChange };
