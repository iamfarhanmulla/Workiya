// Deciding client change requests: one at a time (approve all or some fields, reject with a
// note, or keep an existing client for a duplicate), or many at once (approve only; rows
// with possible duplicates, locations that need a look or ones the approver cannot decide are
// skipped).
const db = require("../config/db");
const requestRepository = require("../repositories/clientChangeRequest.repository");
const dataRepository = require("../repositories/clientChangeData.repository");
const { rulesFor } = require("./clientChangeRules.service");
const { mayDecide } = require("./clientChangeAccess");
const { prepare } = require("./clientChangeApply");
const { logChange } = require("./clientChangeAudit");
const { toRequestDto } = require("./clientChangeDto");
const { requireCompanyId } = require("./companyContext");
const {
  invalid, forbidden, notFound, wrongStatus,
} = require("./clientChangeErrors");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const {
  REQUEST_STATUSES: S, DECISIONS: D, REQUEST_TYPES: T,
} = require("../constants/clientChanges");

const EVENT_OF = Object.freeze({
  [S.APPROVED]: AUDIT_EVENTS.CLIENT_CHANGE_APPROVED,
  [S.PARTLY_APPROVED]: AUDIT_EVENTS.CLIENT_CHANGE_PARTLY_APPROVED,
  [S.REJECTED]: AUDIT_EVENTS.CLIENT_CHANGE_REJECTED,
  [S.MERGED]: AUDIT_EVENTS.CLIENT_CHANGE_MERGED,
});

const LOCATION_EVENT_OF = Object.freeze({
  [S.APPROVED]: AUDIT_EVENTS.CLIENT_LOCATION_APPROVED,
  [S.REJECTED]: AUDIT_EVENTS.CLIENT_LOCATION_REJECTED,
});

const eventOf = (row, status) => (row.request_type === T.LOCATION
  ? LOCATION_EVENT_OF[status] : EVENT_OF[status]);

const hasChecks = (row) => row.request_type === T.LOCATION && row.changes
  && Array.isArray(row.changes.checks) && row.changes.checks.length > 0;

const noteOf = (body) => (body.note ? String(body.note).trim() || null : null);

// The request and whether this person may decide it; throws when not.
async function decidable(user, companyId, rules, id) {
  const row = await requestRepository.findById(companyId, id);
  if (!row) throw notFound();
  if (!(await mayDecide(user, companyId, row.requested_by, rules))) {
    throw forbidden("You cannot decide this request.");
  }
  if (row.status !== S.PENDING) throw wrongStatus();
  return row;
}

async function applyDecision(context, companyId, row, body) {
  const userId = context.user.id;
  const note = noteOf(body);
  if (body.decision === D.REJECT && !note) throw invalid("Add a note saying why.");
  const account = await dataRepository.findAccount(companyId, row.account_id);
  if (!account) throw invalid("This client no longer exists.");
  const plan = await prepare({ companyId, userId }, row, account, body);
  await db.withTransaction(async (tx) => {
    const locked = await requestRepository.lock(tx, companyId, row.id);
    if (!locked || locked.status !== S.PENDING) throw wrongStatus();
    await plan.run(tx);
    await requestRepository.setStatus(tx, {
      companyId,
      id: row.id,
      status: plan.status,
      userId,
      note,
      appliedFields: plan.appliedFields ?? null,
      duplicateOfAccountId: plan.duplicateOfAccountId ?? null,
    });
  });
  await logChange(context, eventOf(row, plan.status), {
    companyId,
    entityId: row.id,
    before: { status: S.PENDING, accountId: row.account_id, fields: plan.before ?? null },
    after: {
      status: plan.status, accountId: row.account_id, note, ...(plan.after || {}),
    },
  });
  return plan.status;
}

// POST /client-changes/:id/decide.
async function decide(context, id, body) {
  const companyId = requireCompanyId(context.user, body.companyId);
  const rules = await rulesFor(companyId);
  const row = await decidable(context.user, companyId, rules, id);
  await applyDecision(context, companyId, row, body);
  return toRequestDto(await requestRepository.findById(companyId, id));
}

// Why one id of a bulk approval is skipped, or null to approve it.
async function skipReason(user, companyId, rules, row) {
  if (!row) return "NOT_FOUND";
  if (row.status !== S.PENDING) return "ALREADY_DECIDED";
  if (!(await mayDecide(user, companyId, row.requested_by, rules))) return "NOT_ALLOWED";
  if (Array.isArray(row.duplicate_hint) && row.duplicate_hint.length > 0) {
    return "POSSIBLE_DUPLICATE";
  }
  if (hasChecks(row)) return "NEEDS_LOOK";
  return null;
}

// One id of a bulk approval -> { id, approved: true } | { id, reason, message? }.
async function approveOne(context, companyId, rules, id) {
  const row = await requestRepository.findById(companyId, id);
  const reason = await skipReason(context.user, companyId, rules, row);
  if (reason) return { id, reason };
  try {
    await applyDecision(context, companyId, row, { decision: D.APPROVE });
    return { id, approved: true };
  } catch (err) {
    if (!err.status || err.status >= 500) throw err;
    return { id, reason: err.errorCode || "FAILED", message: err.message };
  }
}

// POST /client-changes/approve: { ids, companyId? } -> { approved: [ids], skipped }.
// One transaction per request, in order.
async function approveMany(context, ids, requestedCompanyId) {
  const companyId = requireCompanyId(context.user, requestedCompanyId);
  const rules = await rulesFor(companyId);
  const results = await [...new Set(ids)].reduce(
    async (previous, id) => [...(await previous), await approveOne(context, companyId, rules, id)],
    Promise.resolve([]),
  );
  return {
    approved: results.filter((r) => r.approved).map((r) => r.id),
    skipped: results.filter((r) => !r.approved),
  };
}

module.exports = { decide, approveMany, skipReason };
