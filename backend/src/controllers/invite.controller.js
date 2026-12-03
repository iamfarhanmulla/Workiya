const config = require("../config/env");
const inviteService = require("../services/invite.service");
const inviteSending = require("../services/inviteSending.service");
const peopleImport = require("../services/peopleImport.service");
const { ok } = require("../utils/apiResponse");

function requestContext(req) {
  return { ip: req.ip, userAgent: (req.get("user-agent") || "").slice(0, 500) };
}

function sentMessage(emailSent, email) {
  return emailSent
    ? `Invite sent to ${email}.`
    : "Invite saved, but the email could not be sent. Use Resend to try again.";
}

// POST /api/v1/invites
async function create(req, res) {
  const result = await inviteService.invite(req.user, req.body, requestContext(req));
  return ok(res, result, sentMessage(result.emailSent, req.body.email), 201);
}

// POST /api/v1/invites/:id/resend
async function resend(req, res) {
  const result = await inviteService.resend(req.user, req.validated.params.id, requestContext(req));
  return ok(res, result, result.emailSent
    ? `Invite sent again. The new link works for ${config.auth.inviteDays} days.`
    : "The email could not be sent. Try again in a minute.");
}

// DELETE /api/v1/invites/:id
async function cancel(req, res) {
  await inviteService.cancel(req.user, req.validated.params.id, requestContext(req));
  return ok(res, null, "Invite cancelled. The link no longer works.");
}

// POST /api/v1/invites/import/check
async function checkImport(req, res) {
  return ok(res, await peopleImport.check(req.user, req.body));
}

// POST /api/v1/invites/import (one batch). Temporary passwords are in this answer only.
async function importPeople(req, res) {
  const result = await peopleImport.importBatch(req.user, req.body, requestContext(req));
  res.set("Cache-Control", "no-store");
  return ok(res, result);
}

// POST /api/v1/invites/send-pending (one batch of saved-but-unsent invites)
async function sendPending(req, res) {
  const result = await inviteSending.sendPending(req.user, requestContext(req));
  return ok(res, result, `${result.sent} invite(s) sent.`);
}

module.exports = {
  create, resend, cancel, checkImport, importPeople, sendPending,
};
