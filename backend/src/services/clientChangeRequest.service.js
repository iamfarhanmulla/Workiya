// Asking for a client change: add a client (it is created at once as PENDING so a visit can
// point at it), change some details of one of your clients, or remove one. Nothing else
// changes until an approver decides. Also: withdrawing your own waiting request and your list.
const db = require("../config/db");
const requestRepository = require("../repositories/clientChangeRequest.repository");
const dataRepository = require("../repositories/clientChangeData.repository");
const fieldVisitRepository = require("../repositories/fieldVisit.repository");
const accountService = require("./account.service");
const { isUniqueViolation } = require("../repositories/sqlErrors");
const { rulesFor, isDuplicateReason } = require("./clientChangeRules.service");
const { assertCanAsk } = require("./clientChangeAccess");
const { forNew, forEdit } = require("./clientChangeInput");
const { findCandidates, toHint } = require("./clientDuplicates.service");
const { visitTypeFor, auditVisit } = require("./fieldVisit.service");
const { createLocation } = require("./clientLocation.service");
const { logChange } = require("./clientChangeAudit");
const { toRequestDto, statusCounts } = require("./clientChangeDto");
const { requireCompanyId } = require("./companyContext");
const { isSuperAdmin } = require("./tenantScope");
const {
  changeError, invalid, forbidden, notFound, wrongStatus,
} = require("./clientChangeErrors");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const {
  REQUEST_TYPES: T, REQUEST_STATUSES: S, SOURCES, LIST_STATUSES: L,
} = require("../constants/clientChanges");

const textOrNull = (value) => (value ? String(value).trim() || null : null);

async function insertRequest(tx, values) {
  try {
    return await requestRepository.insert(tx, values);
  } catch (err) {
    if (isUniqueViolation(err)) throw changeError("CLIENT_CHANGE_PENDING");
    throw err;
  }
}

// One of the person's own listed clients (what they see on their Clients page).
async function ownListedClient(user, companyId, accountId) {
  if (!accountId) throw invalid("Choose a client.");
  await accountService.getById(user, accountId);
  const account = await dataRepository.findAccount(companyId, accountId);
  if (!account || account.list_status !== L.LISTED) throw notFound("Client not found.");
  return account;
}

async function createNew(ctx, body) {
  const fields = await forNew(ctx.companyId, body.fields);
  const source = body.source === SOURCES.VISIT ? SOURCES.VISIT : SOURCES.CLIENTS;
  const hint = ctx.rules.duplicateCheck
    ? toHint(await findCandidates(ctx.companyId, fields)) : null;
  const visitTypeId = body.visitNow && source === SOURCES.VISIT
    ? await visitTypeFor(ctx.companyId) : null;
  return db.withTransaction(async (tx) => {
    const accountId = await dataRepository.insertPending(tx, ctx.companyId, fields, ctx.userId);
    const id = await insertRequest(tx, {
      ...ctx.base, type: T.NEW, accountId, source, changes: fields, duplicateHint: hint,
    });
    const activityId = visitTypeId ? await fieldVisitRepository.insert(tx, {
      companyId: ctx.companyId, accountId, userId: ctx.userId, activityTypeId: visitTypeId,
    }) : null;
    return { id, accountId, activityId };
  });
}

async function createEdit(ctx, user, body) {
  const account = await ownListedClient(user, ctx.companyId, body.accountId);
  const changes = await forEdit(ctx.companyId, account, body.fields);
  return db.withTransaction(async (tx) => ({
    id: await insertRequest(tx, {
      ...ctx.base, type: T.EDIT, accountId: account.id, changes,
    }),
    accountId: account.id,
  }));
}

// The removal reason as the rules spell it; "Duplicate" needs the client it duplicates.
async function removalOf(ctx, account, body) {
  const wanted = String(body.removalReason || "").trim().toLowerCase();
  const reason = ctx.rules.removalReasons.find((r) => r.toLowerCase() === wanted);
  if (!reason) throw invalid("Choose one of the reasons for removing.");
  if (!isDuplicateReason(reason)) return { reason, duplicateOf: null };
  const target = body.duplicateOfAccountId
    ? await dataRepository.findAccount(ctx.companyId, body.duplicateOfAccountId) : null;
  if (!target || target.id === account.id || target.list_status !== L.LISTED) {
    throw invalid("Choose the client this one duplicates.");
  }
  return { reason, duplicateOf: target.id };
}

async function createRemove(ctx, user, body) {
  const account = await ownListedClient(user, ctx.companyId, body.accountId);
  const { reason, duplicateOf } = await removalOf(ctx, account, body);
  return db.withTransaction(async (tx) => ({
    id: await insertRequest(tx, {
      ...ctx.base,
      type: T.REMOVE,
      accountId: account.id,
      removalReason: reason,
      duplicateOfAccountId: duplicateOf,
    }),
    accountId: account.id,
  }));
}

async function present(companyId, id) {
  return toRequestDto(await requestRepository.findById(companyId, id));
}

// The audit event of a new request: a location has its own (saved at once or asked for).
function requestedEvent(type, made) {
  if (type !== T.LOCATION) return AUDIT_EVENTS.CLIENT_CHANGE_REQUESTED;
  return made.saved ? AUDIT_EVENTS.CLIENT_LOCATION_SAVED : AUDIT_EVENTS.CLIENT_LOCATION_REQUESTED;
}

// POST /client-changes: body { type, accountId?, fields?, reason?, removalReason?,
// duplicateOfAccountId?, source?, visitNow?, activityId?, latitude?, longitude?, accuracyM?,
// address? } -> { request, activityId }.
async function create(context, body) {
  const { user } = context;
  const companyId = requireCompanyId(user, body.companyId);
  if (isSuperAdmin(user)) throw forbidden("The Super Admin changes clients directly.");
  const rules = await rulesFor(companyId);
  assertCanAsk(user, rules, body.type);
  if (body.type === T.EDIT && !textOrNull(body.reason)) throw invalid("Say why it changes.");
  const ctx = {
    companyId,
    userId: user.id,
    rules,
    insert: insertRequest,
    base: {
      companyId, userId: user.id, source: SOURCES.CLIENTS, reason: textOrNull(body.reason),
    },
  };
  const makers = {
    [T.NEW]: () => createNew(ctx, body),
    [T.EDIT]: () => createEdit(ctx, user, body),
    [T.REMOVE]: () => createRemove(ctx, user, body),
    [T.LOCATION]: () => createLocation(ctx, user, body),
  };
  const made = await makers[body.type]();
  const request = await present(companyId, made.id);
  await logChange(context, requestedEvent(body.type, made), {
    companyId,
    entityId: made.id,
    after: {
      type: body.type,
      accountId: made.accountId,
      changes: request.changes,
      reason: request.reason,
      activityId: request.activityId,
      status: request.status,
    },
  });
  if (made.activityId) await auditVisit(context, companyId, made.activityId, made.accountId);
  return { request, activityId: made.activityId ?? null };
}

// POST /client-changes/:id/withdraw: own waiting requests only. A waiting new client goes
// too, unless it already has visits (then it stays, rejected).
async function withdraw(context, id) {
  const { user } = context;
  const companyId = requireCompanyId(user);
  const row = await requestRepository.findById(companyId, id);
  if (!row || row.requested_by !== user.id) throw notFound();
  if (row.status !== S.PENDING) throw wrongStatus("Only a waiting request can be withdrawn.");
  await db.withTransaction(async (tx) => {
    const locked = await requestRepository.lock(tx, companyId, id);
    if (!locked || locked.status !== S.PENDING) throw wrongStatus();
    await requestRepository.setStatus(tx, {
      companyId, id, status: S.WITHDRAWN, userId: user.id, decided: false,
    });
    if (row.request_type !== T.NEW) return;
    const target = { companyId, accountId: row.account_id, userId: user.id };
    if (row.visit_count > 0) await dataRepository.setListStatus(tx, target, L.REJECTED, false);
    else await dataRepository.softDelete(tx, target);
  });
  await logChange(context, AUDIT_EVENTS.CLIENT_CHANGE_WITHDRAWN, {
    companyId, entityId: id, before: { status: S.PENDING }, after: { status: S.WITHDRAWN },
  });
  return present(companyId, id);
}

// GET /client-changes/mine.
async function listMine(user, query) {
  const companyId = requireCompanyId(user, query.companyId);
  const { rows, total, counts } = await requestRepository.listMine(companyId, user.id, query);
  return {
    items: rows.map(toRequestDto),
    total,
    page: query.page,
    pageSize: query.pageSize,
    counts: statusCounts(counts),
  };
}

module.exports = {
  create, withdraw, listMine, removalOf,
};
