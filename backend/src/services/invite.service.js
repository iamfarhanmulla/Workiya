const crypto = require("node:crypto");
const config = require("../config/env");
const db = require("../config/db");
const inviteRepository = require("../repositories/invite.repository");
const adminUsers = require("../repositories/adminUser.repository");
const userRepository = require("../repositories/user.repository");
const passwordResetCodes = require("../repositories/passwordResetCode.repository");
const { isUniqueViolation } = require("../repositories/sqlErrors");
const uniqueness = require("./userUniqueness");
const passwordService = require("./password.service");
const auditService = require("./audit.service");
const authService = require("./auth.service");
const mailService = require("./mail.service");
const teamService = require("./team.service");
const { inviteEmail } = require("./inviteEmail");
const { siteUrl } = require("./emailLayout");
const { resolveCompanyId, toId } = require("./tenantScope");
const { COMPANY_FIRST } = require("./companyContext");
const AppError = require("../utils/AppError");
const seatLimit = require("./seatLimit.service");
const logger = require("../utils/logger");
const { ROLES } = require("../constants/roles");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");

// Who may invite which role. A manager invites employees into their own team only.
const INVITABLE = Object.freeze({
  [ROLES.SUPER_ADMIN]: [ROLES.ADMIN, ROLES.MANAGER, ROLES.EMPLOYEE],
  [ROLES.ADMIN]: [ROLES.MANAGER, ROLES.EMPLOYEE],
  [ROLES.MANAGER]: [ROLES.EMPLOYEE],
});
// 32 random bytes as base64url.
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function newToken() {
  const token = crypto.randomBytes(32).toString("base64url");
  return { token, tokenHash: hashToken(token) };
}

// The token goes after "#", so it never reaches a server log; the page reads it in the browser.
function inviteLink(token) {
  return siteUrl(`/accept-invite#token=${token}`);
}

function linkFields(tokenHash, ctx) {
  return {
    tokenHash,
    validMinutes: config.auth.inviteDays * 24 * 60,
    ip: ctx.ip || null,
    userAgent: ctx.userAgent || null,
  };
}

function audit(eventType, actorId, ctx, fields) {
  return auditService.log({
    eventType,
    entityType: "User",
    performedBy: actorId,
    ipAddress: ctx.ip,
    userAgent: ctx.userAgent,
    ...fields,
  });
}

const notFound = () => new AppError(404, ERROR_CODES.NOT_FOUND, "Invite not found.");
const invalidLink = () => new AppError(
  400,
  ERROR_CODES.AUTH_INVITE_INVALID,
  "This invite link no longer works. Ask your manager or admin to send a new one.",
);

// Company and manager of the new person, by the inviter's role.
async function placement(actor, body) {
  const company = resolveCompanyId(actor, body.companyId);
  if (!company.allowed) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, "You can only invite people to your company.");
  }
  if (company.companyId === null) {
    throw new AppError(400, ERROR_CODES.COMPANY_REQUIRED, COMPANY_FIRST);
  }
  if (body.role === ROLES.MANAGER) {
    // A manager reports to a company admin or a higher manager (checked like the forms).
    const managerId = toId(body.managerId);
    await teamService.checkPlacement(company.companyId, "manager", null, { managerId });
    return { companyId: company.companyId, managerId };
  }
  if (body.role !== ROLES.EMPLOYEE) return { companyId: company.companyId, managerId: null };
  if (actor.roleCode === ROLES.MANAGER) {
    return { companyId: company.companyId, managerId: actor.id };
  }
  const managerId = toId(body.managerId);
  if (managerId !== null && !(await inviteRepository.isManagerOf(managerId, company.companyId))) {
    throw new AppError(400, ERROR_CODES.VALIDATION_FAILED, "Choose a manager from this company.");
  }
  return { companyId: company.companyId, managerId };
}

// The email (and the username an invite saves: the whole email) must be free in the company.
async function ensureEmailFree(companyId, email) {
  const owner = await inviteRepository.findEmailOwner(companyId, email);
  if (owner) {
    throw uniqueness.emailTaken(owner.pendingInvite
      ? "This person already has an invite. Use Resend in the list."
      : uniqueness.EMAIL_TAKEN_MESSAGE);
  }
  await uniqueness.assertAvailable({ companyId, username: email });
}

async function inviterName(actor) {
  const row = await userRepository.findActiveById(actor.id);
  if (!row) return "Your admin";
  return [row.first_name, row.last_name].filter(Boolean).join(" ") || row.email;
}

// Emails the link, with the company code and username they will sign in with. False when it
// could not be sent: the invite stays and can be resent.
async function sendInvite(pending, token, fromName) {
  const link = inviteLink(token);
  const email = inviteEmail({
    inviterName: fromName,
    companyName: pending.companyName,
    companyCode: pending.companyCode,
    username: pending.username,
    roleName: pending.roleName,
    link,
    days: config.auth.inviteDays,
  });
  try {
    return await mailService.send({ to: pending.email, ...email, devPreview: link });
  } catch (err) {
    logger.error({ err, userId: pending.id }, "Invite email could not be sent");
    return false;
  }
}

async function createInvitedUser(actor, body, place, link) {
  const roleId = await adminUsers.roleIdByCode(body.role);
  // A hash of a secret nobody knows: the account cannot sign in until the invite is accepted.
  const unusable = await passwordService.hashPassword(crypto.randomBytes(32).toString("hex"));
  try {
    return await inviteRepository.create({
      ...place,
      roleId,
      email: body.email,
      firstName: body.firstName,
      lastName: body.lastName,
      phoneNumber: body.phoneNumber,
      passwordHash: unusable.passwordHash,
      createdBy: actor.id,
    }, link);
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw uniqueness.fromUniqueViolation(err) || uniqueness.emailTaken();
    }
    throw err;
  }
}

// body: { role, email, firstName, lastName?, phoneNumber?, managerId?, companyId? }.
async function invite(actor, body, ctx) {
  if (!(INVITABLE[actor.roleCode] || []).includes(body.role)) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, "You can't invite someone with this role.");
  }
  const place = await placement(actor, body);
  await seatLimit.assertSeatsFree(place.companyId);
  await ensureEmailFree(place.companyId, body.email);
  const { token, tokenHash } = newToken();
  const userId = await createInvitedUser(actor, body, place, linkFields(tokenHash, ctx));
  const created = await inviteRepository.findPending(actor, userId);
  const emailSent = await sendInvite(created, token, await inviterName(actor));
  await audit(AUDIT_EVENTS.USER_INVITED, actor.id, ctx, {
    entityId: userId,
    companyId: place.companyId,
    newValue: {
      email: body.email, role: body.role, managerId: place.managerId, emailSent,
    },
  });
  return { id: userId, emailSent };
}

// Admins manage every invite in their company below admin level; a manager only the
// employees invited into their own team.
function mayManage(actor, pending) {
  if (actor.roleCode === ROLES.SUPER_ADMIN) return true;
  if (actor.roleCode === ROLES.ADMIN) return pending.roleCode !== ROLES.ADMIN;
  return actor.roleCode === ROLES.MANAGER
    && pending.roleCode === ROLES.EMPLOYEE
    && Number(pending.managerId) === Number(actor.id);
}

async function pendingInviteFor(actor, userId) {
  const pending = await inviteRepository.findPending(actor, userId);
  if (!pending || !mayManage(actor, pending)) throw notFound();
  return pending;
}

async function resend(actor, userId, ctx) {
  const pending = await pendingInviteFor(actor, userId);
  const cooldown = config.auth.inviteResendCooldownSeconds;
  if (await passwordResetCodes.requestedWithin(pending.id, inviteRepository.PURPOSE, cooldown)) {
    throw new AppError(
      429,
      ERROR_CODES.RATE_LIMITED,
      "An invite was just sent. Wait a minute before sending it again.",
    );
  }
  const { token, tokenHash } = newToken();
  await inviteRepository.renewLink(pending, linkFields(tokenHash, ctx), actor.id);
  const emailSent = await sendInvite(pending, token, await inviterName(actor));
  await audit(AUDIT_EVENTS.USER_INVITE_RESENT, actor.id, ctx, {
    entityId: pending.id, companyId: pending.companyId, newValue: { emailSent },
  });
  return { emailSent };
}

async function cancel(actor, userId, ctx) {
  const pending = await pendingInviteFor(actor, userId);
  if (!(await inviteRepository.cancel(pending.id, actor.id))) throw notFound();
  await audit(AUDIT_EVENTS.USER_INVITE_CANCELLED, actor.id, ctx, {
    entityId: pending.id,
    companyId: pending.companyId,
    oldValue: { email: pending.email, role: pending.roleCode },
  });
}

async function findByToken(token) {
  if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) return null;
  return inviteRepository.findByTokenHash(hashToken(token));
}

// What the "Accept invite" page shows. Same error for every bad link.
async function details(token) {
  const found = await findByToken(token);
  if (!found) throw invalidLink();
  return {
    email: found.email,
    firstName: found.firstName,
    lastName: found.lastName,
    companyName: found.companyName,
    companyCode: found.companyCode,
    username: found.username,
    roleName: found.roleName,
    inviterName: found.inviterName,
    managerName: found.managerName,
  };
}

// Sets the person's own password, marks the invite used and signs them in.
async function accept({
  token, newPassword, ip, userAgent,
}) {
  const ctx = { ip, userAgent };
  const found = await findByToken(token);
  if (!found) {
    await audit(AUDIT_EVENTS.USER_INVITE_FAILED, null, ctx, { newValue: { reason: "BAD_LINK" } });
    throw invalidLink();
  }
  const hashed = await passwordService.hashPassword(newPassword);
  // Throwing inside the transaction rolls back a consumed link if the account changed meanwhile.
  await db.withTransaction(async (tx) => {
    const used = await passwordResetCodes.consume(tx, found.codeId);
    if (!used || !(await inviteRepository.accept(tx, { userId: found.id, ...hashed }))) {
      throw invalidLink();
    }
  });
  await audit(AUDIT_EVENTS.USER_INVITE_ACCEPTED, found.id, ctx, {
    entityId: found.id, companyId: found.companyId,
  });
  return authService.startSession(found.id, ctx, "INVITE");
}

module.exports = {
  invite,
  resend,
  cancel,
  details,
  accept,
  hashToken,
  newToken,
  linkFields,
  sendInvite,
  inviterName,
  INVITABLE,
};
