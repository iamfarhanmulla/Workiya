const crypto = require("node:crypto");
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const { ERROR_CODES } = require("../constants/errorCodes");
const { COOKIE_NAMES } = require("../utils/authCookies");
const { fail } = require("../utils/apiResponse");
const logger = require("../utils/logger");
const { storeFor } = require("./redisRateLimitStore");

const WINDOW_MS = 15 * 60 * 1000;

function rateLimitedHandler(_req, res) {
  return fail(res, 429, ERROR_CODES.RATE_LIMITED, "Too many requests. Please try again later.");
}

function ipKey(req) {
  return ipKeyGenerator(req.ip || "");
}

function bodyText(req, name) {
  const value = req.body ? req.body[name] : undefined;
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

// One budget per IP, company code and username / email.
function loginKey(req) {
  return `${ipKey(req)}|${bodyText(req, "companyCode")}|${bodyText(req, "login")}`;
}

function readRefreshCookie(req) {
  return req.cookies ? req.cookies[COOKIE_NAMES.REFRESH] : undefined;
}

// Keyed by the refresh token itself, so users behind one office NAT do not share a budget.
function refreshKey(req) {
  return crypto.createHash("sha256").update(readRefreshCookie(req)).digest("hex");
}

// A refresh without a cookie is rejected before any DB work, so it does not spend a budget.
function hasNoRefreshCookie(req) {
  return !readRefreshCookie(req);
}

// With Upstash configured the counters are shared by every instance; if Redis is down the
// request is let through (and logged) rather than locking everyone out. Account lockout in
// the database still applies to logins either way.
function limiter(name, limit, extra) {
  return rateLimit({
    windowMs: WINDOW_MS,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: rateLimitedHandler,
    store: storeFor(name),
    passOnStoreError: true,
    logger,
    ...extra,
  });
}

// Ceiling per IP across all accounts, against password spraying.
function createLoginIpLimiter() {
  return limiter("login-ip", 100, { keyGenerator: ipKey });
}

// Tighter ceiling per IP and account (company code + login), against targeted guessing.
function createLoginLimiter() {
  return limiter("login", 10, { keyGenerator: loginKey });
}

function createRefreshLimiter() {
  return limiter("refresh", 30, { keyGenerator: refreshKey, skip: hasNoRefreshCookie });
}

function createRefreshIpLimiter() {
  return limiter("refresh-ip", 600, { keyGenerator: ipKey, skip: hasNoRefreshCookie });
}

// "Forgot password" emails: a few per account, against flooding someone's inbox.
function createForgotIpLimiter() {
  return limiter("forgot-ip", 20, { keyGenerator: ipKey });
}

function createForgotLimiter() {
  return limiter("forgot", 5, { keyGenerator: loginKey });
}

// Code checks. Each code also dies after 5 wrong tries, so guessing 6 digits is hopeless.
function createResetIpLimiter() {
  return limiter("reset-ip", 50, { keyGenerator: ipKey });
}

function createResetLimiter() {
  return limiter("reset", 10, { keyGenerator: loginKey });
}

// Invite links: looking one up and accepting it (public), per IP.
function createInviteIpLimiter() {
  return limiter("invite-ip", 30, { keyGenerator: ipKey });
}

// Changing your own password while signed in, per IP.
function createChangePasswordLimiter() {
  return limiter("change-password", 10, { keyGenerator: ipKey });
}

module.exports = {
  inviteIpLimiter: createInviteIpLimiter(),
  changePasswordLimiter: createChangePasswordLimiter(),
  createInviteIpLimiter,
  createChangePasswordLimiter,
  loginIpLimiter: createLoginIpLimiter(),
  loginLimiter: createLoginLimiter(),
  refreshIpLimiter: createRefreshIpLimiter(),
  refreshLimiter: createRefreshLimiter(),
  forgotIpLimiter: createForgotIpLimiter(),
  forgotLimiter: createForgotLimiter(),
  resetIpLimiter: createResetIpLimiter(),
  resetLimiter: createResetLimiter(),
  createLoginIpLimiter,
  createLoginLimiter,
  createRefreshIpLimiter,
  createRefreshLimiter,
  createForgotIpLimiter,
  createForgotLimiter,
  createResetIpLimiter,
  createResetLimiter,
  loginKey,
};
