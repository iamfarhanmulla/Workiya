const config = require("../config/env");
const inviteRepository = require("../repositories/invite.repository");
const importRepository = require("../repositories/peopleImport.repository");
const auditService = require("./audit.service");
const inviteService = require("./invite.service");
const AppError = require("../utils/AppError");
const { ROLES } = require("../constants/roles");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");

// Sends invites that were saved without an email (an import, or "send later"), a few per
// request: the API must answer within its time limit, and the mailbox has a daily limit.
const BATCH = 10;
const TIME_BUDGET_MS = 6000;

async function quotaLeft() {
  const sentToday = await importRepository.emailsSentSince(24);
  return Math.max(0, config.mail.dailyLimit - sentToday);
}

// Makes a link, emails it; a failed email takes the link back so the person stays "Not sent".
async function sendOne(pending, fromName, ctx, actorId) {
  const { token, tokenHash } = inviteService.newToken();
  await inviteRepository.renewLink(pending, inviteService.linkFields(tokenHash, ctx), actorId);
  if (await inviteService.sendInvite(pending, token, fromName)) return true;
  await importRepository.deleteLinks(pending.id);
  return false;
}

async function sendBatch(batch, fromName, ctx, actorId) {
  const started = Date.now();
  const tally = { sent: 0, failed: 0 };
  await batch.reduce(async (previous, pending) => {
    await previous;
    if (Date.now() - started > TIME_BUDGET_MS) return;
    if (await sendOne(pending, fromName, ctx, actorId)) tally.sent += 1;
    else tally.failed += 1;
  }, Promise.resolve());
  return tally;
}

// One batch. notSent: how many still wait afterwards. The caller repeats while sent > 0.
async function sendPending(actor, ctx) {
  if (![ROLES.SUPER_ADMIN, ROLES.ADMIN].includes(actor.roleCode)) {
    throw new AppError(403, ERROR_CODES.FORBIDDEN, "Only admins can send pending invites.");
  }
  const left = await quotaLeft();
  const batch = left > 0 ? await importRepository.findNotSent(actor, Math.min(BATCH, left)) : [];
  const tally = batch.length > 0
    ? await sendBatch(batch, await inviteService.inviterName(actor), ctx, actor.id)
    : { sent: 0, failed: 0 };
  if (batch.length > 0) {
    await auditService.log({
      eventType: AUDIT_EVENTS.INVITES_SENT,
      entityType: "User",
      companyId: actor.companyId ?? null,
      performedBy: actor.id,
      newValue: tally,
      ipAddress: ctx.ip,
      userAgent: ctx.userAgent,
    });
  }
  return {
    ...tally,
    notSent: await importRepository.countNotSent(actor),
    quotaLeft: Math.max(0, left - tally.sent - tally.failed),
  };
}

module.exports = { sendPending, BATCH };
