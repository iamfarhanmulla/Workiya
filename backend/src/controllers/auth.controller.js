const config = require("../config/env");
const authService = require("../services/auth.service");
const forgotPasswordService = require("../services/forgotPassword.service");
const inviteService = require("../services/invite.service");
const passwordChangeService = require("../services/passwordChange.service");
const { ok } = require("../utils/apiResponse");
const { COOKIE_NAMES, setAuthCookies, clearAuthCookies } = require("../utils/authCookies");

function requestContext(req) {
  return {
    ip: req.ip,
    userAgent: (req.get("user-agent") || "").slice(0, 500),
  };
}

function readRefreshCookie(req) {
  return req.cookies ? req.cookies[COOKIE_NAMES.REFRESH] : undefined;
}

async function login(req, res) {
  const { email, password, rememberMe } = req.body;
  const session = await authService.login({
    email, password, rememberMe, ...requestContext(req),
  });
  setAuthCookies(res, session);
  return ok(res, { user: session.user }, "Login successful.");
}

async function refresh(req, res) {
  try {
    const session = await authService.refresh({
      refreshToken: readRefreshCookie(req), ...requestContext(req),
    });
    // A concurrent rotation already sent this browser new cookies; keep them.
    if (!session.rotatedConcurrently) {
      setAuthCookies(res, session);
    }
    return ok(res, { user: session.user }, "Session refreshed.");
  } catch (err) {
    // Only a rejected session ends it; a transient failure (e.g. DB down) keeps the cookies
    // for a retry.
    if (err.status === 401) {
      clearAuthCookies(res);
    }
    throw err;
  }
}

async function logout(req, res) {
  try {
    await authService.logout({ refreshToken: readRefreshCookie(req), ...requestContext(req) });
  } finally {
    clearAuthCookies(res);
  }
  return ok(res, null, "Logged out.");
}

async function me(req, res) {
  const user = await authService.me(req.user.id);
  return ok(res, { user });
}

// Always the same answer, so it cannot be used to find out which emails have an account.
async function forgotPassword(req, res) {
  await forgotPasswordService.requestCode({ email: req.body.email, ...requestContext(req) });
  return ok(
    res,
    null,
    "If this email is registered, we have sent a 6-digit code to it. "
      + `It is valid for ${config.auth.resetCodeMinutes} minutes.`,
  );
}

async function resetPassword(req, res) {
  const { email, code, newPassword } = req.body;
  await forgotPasswordService.resetPassword({
    email, code, newPassword, ...requestContext(req),
  });
  return ok(res, null, "Password changed. Sign in with your new password.");
}

// Who sent the invite and to which company, for the "Accept invite" page.
async function inviteDetails(req, res) {
  return ok(res, { invite: await inviteService.details(req.body.token) });
}

// Sets the invited person's password and signs them in.
async function acceptInvite(req, res) {
  const session = await inviteService.accept({
    token: req.body.token, newPassword: req.body.newPassword, ...requestContext(req),
  });
  setAuthCookies(res, session);
  return ok(res, { user: session.user }, "Welcome! Your account is ready.");
}

// The signed-in user picks a new password; other sessions end and this one is renewed.
async function changePassword(req, res) {
  const session = await passwordChangeService.changePassword({
    userId: req.user.id,
    currentPassword: req.body.currentPassword,
    newPassword: req.body.newPassword,
    ...requestContext(req),
  });
  setAuthCookies(res, session);
  return ok(res, { user: session.user }, "Password changed.");
}

module.exports = {
  login,
  refresh,
  logout,
  me,
  forgotPassword,
  resetPassword,
  inviteDetails,
  acceptInvite,
  changePassword,
};
