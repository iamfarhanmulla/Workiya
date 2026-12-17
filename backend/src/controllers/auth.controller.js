const config = require("../config/env");
const authService = require("../services/auth.service");
const forgotPasswordService = require("../services/forgotPassword.service");
const inviteService = require("../services/invite.service");
const passwordChangeService = require("../services/passwordChange.service");
const viewAsService = require("../services/viewAs.service");
const authSessions = require("../services/authSessions.service");
const { verifyViewAsToken } = require("../services/token.service");
const { companyIdOf } = require("../middleware/authenticate");
const { ok } = require("../utils/apiResponse");
const {
  COOKIE_NAMES, setAuthCookies, clearAuthCookies, clearViewAsCookie,
} = require("../utils/authCookies");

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
  const {
    companyCode, login: typedLogin, password, rememberMe,
  } = req.body;
  const session = await authService.login({
    companyCode, login: typedLogin, password, rememberMe, ...requestContext(req),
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

// Signing out during "View as admin" also ends the view (and logs that it ended).
async function endViewOnSignOut(req) {
  const token = req.cookies ? req.cookies[COOKIE_NAMES.VIEW_AS] : undefined;
  if (!token) return;
  try {
    const claims = verifyViewAsToken(token);
    await viewAsService.end({
      id: Number(claims.sub),
      companyId: companyIdOf(claims),
      viewAs: { actorId: claims.act, adminName: claims.un },
    }, "sign-out", requestContext(req));
  } catch {
    // An expired or foreign view cookie is simply cleared below.
  }
}

async function logout(req, res) {
  try {
    await endViewOnSignOut(req);
    await authService.logout({ refreshToken: readRefreshCookie(req), ...requestContext(req) });
  } finally {
    clearAuthCookies(res);
  }
  return ok(res, null, "Logged out.");
}

async function sessions(req, res) {
  return ok(res, await authSessions.list(req.user, readRefreshCookie(req)));
}

async function revokeOtherSessions(req, res) {
  const ended = await authSessions.revokeOthers(
    req.user,
    readRefreshCookie(req),
    requestContext(req),
  );
  const message = ended === 1 ? "1 other session ended." : `${ended} other sessions ended.`;
  return ok(res, { ended }, message);
}

// POST /auth/view-as/exit: back to the Super Admin's own view.
async function exitViewAs(req, res) {
  await viewAsService.end(req.user, "exit", requestContext(req));
  clearViewAsCookie(res);
  return ok(res, null, "You are back in your own account.");
}

// While viewing as an admin: that admin, plus who is viewing and until when.
async function me(req, res) {
  const user = await authService.me(req.user.id);
  const viewAs = req.user.viewAs ? {
    actorName: req.user.viewAs.actorName,
    companyName: req.user.viewAs.companyName,
    reason: req.user.viewAs.reason,
    expiresAt: req.user.viewAs.expiresAt,
  } : null;
  return ok(res, { user: viewAs ? { ...user, viewAs } : user });
}

// Always the same answer, so it cannot be used to find out which companies or people exist
// (or whether they have an email: someone without one asks their admin to reset it).
async function forgotPassword(req, res) {
  const { companyCode, login: typedLogin } = req.body;
  await forgotPasswordService.requestCode({
    companyCode, login: typedLogin, ...requestContext(req),
  });
  return ok(
    res,
    null,
    "If this account exists and has an email address, we have sent a 6-digit code to it. "
      + `It is valid for ${config.auth.resetCodeMinutes} minutes.`,
  );
}

async function resetPassword(req, res) {
  const {
    companyCode, login: typedLogin, code, newPassword,
  } = req.body;
  await forgotPasswordService.resetPassword({
    companyCode, login: typedLogin, code, newPassword, ...requestContext(req),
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
  exitViewAs,
  sessions,
  revokeOtherSessions,
};
