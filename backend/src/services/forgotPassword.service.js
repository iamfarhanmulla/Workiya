const crypto = require("node:crypto");
const argon2 = require("argon2");
const { waitUntil } = require("@vercel/functions");
const config = require("../config/env");
const db = require("../config/db");
const userRepository = require("../repositories/user.repository");
const resetCodeRepository = require("../repositories/passwordResetCode.repository");
const userPasswordRepository = require("../repositories/userPassword.repository");
const passwordService = require("./password.service");
const mailService = require("./mail.service");
const auditService = require("./audit.service");
const { resetCodeEmail } = require("./resetCodeEmail");
const AppError = require("../utils/AppError");
const logger = require("../utils/logger");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");

const PURPOSE = "RESET";
const ENTITY_USER = "User";
const CODE_RANGE = 1000000;

function generateCode() {
  return String(crypto.randomInt(CODE_RANGE)).padStart(6, "0");
}

function invalidCode() {
  return new AppError(
    400,
    ERROR_CODES.AUTH_RESET_CODE_INVALID,
    "The code is wrong or has expired. Ask for a new code.",
  );
}

function audit(eventType, ctx, fields) {
  return auditService.log({
    eventType,
    entityType: ENTITY_USER,
    ipAddress: ctx.ip,
    userAgent: ctx.userAgent,
    ...fields,
  });
}

function userFields(row) {
  return { entityId: row.id, companyId: row.company_id, performedBy: row.id };
}

// Why no account was found, plus what was typed (company code and login, never a secret).
function unknownFields(match, typed, extra = {}) {
  return {
    newValue: {
      ...extra,
      reason: match.companyFound ? "UNKNOWN_USER" : "UNKNOWN_COMPANY",
      companyCode: typed.companyCode,
      login: typed.login,
    },
  };
}

async function sendCode(row, code) {
  try {
    return await mailService.send({
      to: row.email,
      ...resetCodeEmail(code, config.auth.resetCodeMinutes),
      devPreview: `Password reset code: ${code}`,
    });
  } catch (err) {
    logger.error({ err, userId: row.id }, "Failed to send the password reset email");
    return false;
  }
}

// Stores a fresh code (retiring older ones) and emails it. A request inside the cooldown is
// dropped quietly, so the endpoint cannot be used to flood someone's inbox.
async function issueCode(row, ctx) {
  const coolingDown = await resetCodeRepository.requestedWithin(
    row.id,
    PURPOSE,
    config.auth.resetCodeCooldownSeconds,
  );
  if (coolingDown) {
    await audit(AUDIT_EVENTS.AUTH_PASSWORD_RESET_REQUESTED, ctx, {
      ...userFields(row), newValue: { sent: false, reason: "COOLDOWN" },
    });
    return;
  }
  const code = generateCode();
  await resetCodeRepository.replace({
    userId: row.id,
    companyId: row.company_id,
    purpose: PURPOSE,
    codeHash: await argon2.hash(code, passwordService.ARGON2_OPTIONS),
    validMinutes: config.auth.resetCodeMinutes,
    ip: ctx.ip || null,
    userAgent: ctx.userAgent || null,
    createdBy: row.id,
  });
  const sent = await sendCode(row, code);
  await audit(AUDIT_EVENTS.AUTH_PASSWORD_RESET_REQUESTED, ctx, {
    ...userFields(row), newValue: { sent },
  });
}

// Someone without an email cannot get a code: their admin resets the password for them.
async function answerRequest(match, typed, ctx) {
  const { row } = match;
  if (row && row.email) {
    await issueCode(row, ctx);
    return;
  }
  await audit(AUDIT_EVENTS.AUTH_PASSWORD_RESET_REQUESTED, ctx, row
    ? { ...userFields(row), newValue: { sent: false, reason: "NO_EMAIL" } }
    : unknownFields(match, typed, { sent: false }));
}

// The reply is the same, and about as fast, whether or not the company and the person exist
// (or have an email): the lookup is the only work done before answering. Making and emailing
// the code runs after the response; waitUntil keeps a Vercel function alive until it ends
// (elsewhere it does nothing). The returned task lets tests wait for it.
async function requestCode({
  companyCode, login, ip, userAgent,
}) {
  const ctx = { ip, userAgent };
  const match = await userRepository.findActiveForLogin(companyCode, login);
  const task = answerRequest(match, { companyCode, login }, ctx)
    .catch((err) => logger.error({ err }, "Password reset request failed"));
  waitUntil(task);
  return { task };
}

async function verifyCode(live, code) {
  try {
    return await argon2.verify(live.code_hash, code);
  } catch {
    return false;
  }
}

// Unknown company or person, no live code and a wrong code all cost one Argon2 check and
// give the same 400, so the answer does not reveal which one it was. A wrong code uses up one
// of its tries.
async function checkCode(match, { typed, code }, ctx) {
  const { row } = match;
  const live = row
    ? await resetCodeRepository.findLive(row.id, PURPOSE, config.auth.resetCodeMaxAttempts)
    : null;
  if (!live) {
    await passwordService.dummyVerify();
    await audit(AUDIT_EVENTS.AUTH_PASSWORD_RESET_FAILED, ctx, row
      ? { ...userFields(row), newValue: { reason: "NO_LIVE_CODE" } }
      : unknownFields(match, typed));
    throw invalidCode();
  }
  if (!(await verifyCode(live, code))) {
    const attemptCount = await resetCodeRepository.recordFailedAttempt(live.id);
    await audit(AUDIT_EVENTS.AUTH_PASSWORD_RESET_FAILED, ctx, {
      ...userFields(row), newValue: { reason: "WRONG_CODE", attemptCount },
    });
    throw invalidCode();
  }
  return live;
}

// Using the code, setting the password, clearing any lockout and signing out every session
// happen in one transaction; a code that another request used first changes nothing.
async function resetPassword({
  companyCode, login, code, newPassword, ip, userAgent,
}) {
  const ctx = { ip, userAgent };
  const match = await userRepository.findActiveForLogin(companyCode, login);
  const live = await checkCode(match, { typed: { companyCode, login }, code }, ctx);
  const { row } = match;
  const hashed = await passwordService.hashPassword(newPassword);
  const result = await db.withTransaction(async (tx) => {
    if (!(await resetCodeRepository.consume(tx, live.id))) {
      throw invalidCode();
    }
    return userPasswordRepository.resetPasswordIn(tx, {
      userId: row.id, ...hashed, updatedBy: row.id,
    });
  });
  await audit(AUDIT_EVENTS.AUTH_PASSWORD_RESET_COMPLETED, ctx, {
    ...userFields(row), newValue: { revokedSessions: result.revokedSessions },
  });
}

module.exports = { requestCode, resetPassword, generateCode };
