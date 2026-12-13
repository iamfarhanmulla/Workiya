// "View as admin": the Super Admin sees a company exactly as its Company Admin does, read-only,
// for 30 minutes, after giving a reason. Starting and ending are audited; while viewing, the
// server refuses every change (middleware/authenticate.js).
const adminUsers = require("../repositories/adminUser.repository");
const viewAsRepository = require("../repositories/viewAs.repository");
const { signViewAsToken } = require("./token.service");
const auditService = require("./audit.service");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");

const VIEW_AS_MINUTES = 30;
const MINUTE_MS = 60 * 1000;

const fullName = (p) => p?.displayName
  || [p?.firstName, p?.lastName].filter(Boolean).join(" ") || p?.email || "Super Admin";

function audit(eventType, entry, ctx) {
  return auditService.log({
    eventType,
    entityType: "User",
    ipAddress: ctx.ip,
    userAgent: ctx.userAgent,
    ...entry,
  });
}

// actor: the Super Admin (req.user). Returns { token, maxAgeMs, view } for the cookie and the
// answer. A company without a joined admin cannot be viewed.
async function start(actor, companyId, reason, ctx) {
  const admin = await viewAsRepository.findJoinedAdmin(companyId);
  if (!admin) {
    throw new AppError(
      409,
      ERROR_CODES.CONFLICT,
      "This company has no Company Admin who has joined yet, so there is nobody to view as.",
    );
  }
  const actorName = fullName(await adminUsers.auditSnapshot(actor.id));
  const view = {
    actorId: actor.id,
    actorName,
    adminId: admin.id,
    adminName: admin.name,
    roleId: admin.roleId,
    companyId: Number(companyId),
    companyName: admin.companyName,
    reason: reason.trim(),
  };
  const maxAgeMs = VIEW_AS_MINUTES * MINUTE_MS;
  const token = signViewAsToken(view, VIEW_AS_MINUTES * 60);
  const expiresAt = new Date(Date.now() + maxAgeMs).toISOString();
  await audit(AUDIT_EVENTS.VIEW_AS_STARTED, {
    entityId: admin.id,
    companyId: view.companyId,
    performedBy: actor.id,
    newValue: {
      admin: admin.name, reason: view.reason, minutes: VIEW_AS_MINUTES, expiresAt,
    },
  }, ctx);
  return { token, maxAgeMs, view: { ...view, expiresAt } };
}

// Ends the view the request is in (user: req.user while viewing). how: "exit" or "sign-out".
async function end(user, how, ctx) {
  if (!user?.viewAs) return false;
  await audit(AUDIT_EVENTS.VIEW_AS_ENDED, {
    entityId: user.id,
    companyId: user.companyId,
    performedBy: user.viewAs.actorId,
    newValue: { admin: user.viewAs.adminName, how },
  }, ctx);
  return true;
}

module.exports = { start, end, VIEW_AS_MINUTES };
