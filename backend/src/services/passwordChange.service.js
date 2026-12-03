const passwordService = require("./password.service");
const auditService = require("./audit.service");
const authService = require("./auth.service");
const userRepository = require("../repositories/user.repository");
const userPasswordRepository = require("../repositories/userPassword.repository");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");

function audit(eventType, row, ctx, newValue) {
  return auditService.log({
    eventType,
    entityType: "User",
    entityId: row.id,
    companyId: row.company_id,
    performedBy: row.id,
    newValue,
    ipAddress: ctx.ip,
    userAgent: ctx.userAgent,
  });
}

async function refuse(row, ctx, reason, status, errorCode, message) {
  await audit(AUDIT_EVENTS.AUTH_PASSWORD_CHANGE_FAILED, row, ctx, { reason });
  throw new AppError(status, errorCode, message);
}

// The signed-in user replaces their password (for example the temporary one an admin set).
// Every other session ends; the caller gets a fresh session for this browser.
async function changePassword({
  userId, currentPassword, newPassword, ip, userAgent,
}) {
  const ctx = { ip, userAgent };
  const row = await userRepository.findActiveWithPasswordById(userId);
  if (!row) {
    throw new AppError(401, ERROR_CODES.AUTH_REQUIRED, "Authentication required.");
  }
  if (!(await passwordService.verifyPassword(row, currentPassword))) {
    await refuse(
      row,
      ctx,
      "WRONG_CURRENT_PASSWORD",
      400,
      ERROR_CODES.AUTH_CURRENT_PASSWORD_WRONG,
      "Your current password is not correct.",
    );
  }
  if (await passwordService.verifyPassword(row, newPassword)) {
    await refuse(
      row,
      ctx,
      "SAME_PASSWORD",
      400,
      ERROR_CODES.VALIDATION_FAILED,
      "Choose a new password that is different from the current one.",
    );
  }
  const hashed = await passwordService.hashPassword(newPassword);
  const result = await userPasswordRepository.resetPassword({
    userId: row.id, ...hashed, mustChangePassword: false, updatedBy: row.id,
  });
  await audit(AUDIT_EVENTS.AUTH_PASSWORD_CHANGED, row, ctx, {
    wasTemporary: row.must_change_password === true,
    revokedSessions: result.revokedSessions,
  });
  return authService.startSession(row.id, ctx, "PASSWORD_CHANGE");
}

module.exports = { changePassword };
