// The Super Admin's System page: health, emails that failed, sign-in problems and unlocking.
// (A person's own sessions live under /auth, where the browser sends its sign-in cookie.)
const systemRepository = require("../repositories/system.repository");
const auditService = require("./audit.service");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");

const SLOW_DB_MS = 500;
const NIGHTLY_LATE_HOURS = 26;
const HOUR_MS = 60 * 60 * 1000;

// Each card: { state: OK | WARN | DOWN, ... }.
async function health(now = new Date()) {
  let dbMs = null;
  try {
    dbMs = await systemRepository.pingMs();
  } catch {
    return {
      api: { state: "OK" },
      database: { state: "DOWN", ms: null },
      emails: { state: "WARN", failed24h: null },
      nightly: { state: "WARN", lastRun: null },
    };
  }
  const numbers = await systemRepository.healthNumbers();
  const lastRun = numbers.nightlyLastRun ?? null;
  const late = !lastRun || now - new Date(lastRun) > NIGHTLY_LATE_HOURS * HOUR_MS;
  return {
    api: { state: "OK" },
    database: { state: dbMs > SLOW_DB_MS ? "WARN" : "OK", ms: dbMs },
    emails: {
      state: numbers.emailsFailed24h > 0 ? "WARN" : "OK", failed24h: numbers.emailsFailed24h,
    },
    nightly: { state: late ? "WARN" : "OK", lastRun },
  };
}

const failedEmails = () => systemRepository.failedEmails();

async function security() {
  const [failedSignIns, lockedAccounts] = await Promise.all([
    systemRepository.failedSignIns(), systemRepository.lockedAccounts(),
  ]);
  return { failedSignIns, lockedAccounts };
}

// ctx: { userId, ip, userAgent }.
async function unlock(ctx, userId) {
  if (!(await systemRepository.unlock(userId, ctx.userId))) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, "This account is not locked.");
  }
  await auditService.log({
    eventType: AUDIT_EVENTS.USER_UNLOCKED,
    entityType: "User",
    entityId: userId,
    performedBy: ctx.userId,
    ipAddress: ctx.ip,
    userAgent: ctx.userAgent,
  });
}

module.exports = {
  health, failedEmails, security, unlock,
};
