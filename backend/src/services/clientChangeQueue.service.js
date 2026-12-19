// The approvers' side of client changes: the list with its cards (and the Locations cards),
// the nav badge count and one request in full (the requester may open their own too).
const requestRepository = require("../repositories/clientChangeRequest.repository");
const queueRepository = require("../repositories/clientChangeQueue.repository");
const dataRepository = require("../repositories/clientChangeData.repository");
const infoRepository = require("../repositories/clientChangeInfo.repository");
const locationRepository = require("../repositories/clientLocation.repository");
const locationKpisRepository = require("../repositories/clientLocationKpis.repository");
const { getRules: dayRulesFor } = require("./dayRules.service");
const { rulesFor } = require("./clientChangeRules.service");
const { queueScope, mayDecide } = require("./clientChangeAccess");
const { findCandidates } = require("./clientDuplicates.service");
const {
  toRequestDto, typeCounts, toKpis, toClientDto,
} = require("./clientChangeDto");
const { requireCompanyId } = require("./companyContext");
const { toCheckIns, toLocationKpis } = require("./clientLocationDto");
const { notFound } = require("./clientChangeErrors");
const {
  OLD_AFTER_DAYS, REQUEST_TYPES: T, CHECK_INS_SHOWN,
} = require("../constants/clientChanges");

const EMPTY_KPIS = toKpis({});

async function locationKpisOf(companyId, scope) {
  const { farVisitMeters } = await dayRulesFor(companyId);
  const row = await locationKpisRepository.locationKpis(companyId, scope, farVisitMeters);
  return toLocationKpis(row, farVisitMeters);
}

// GET /client-changes: rows, counts by type and the cards.
async function list(user, query) {
  const companyId = requireCompanyId(user, query.companyId);
  const scope = queueScope(user, await rulesFor(companyId));
  const page = { page: query.page, pageSize: query.pageSize };
  if (!scope) {
    return {
      items: [],
      total: 0,
      ...page,
      counts: typeCounts([]),
      kpis: EMPTY_KPIS,
      locationKpis: toLocationKpis(null, null),
    };
  }
  const [found, kpis, locationKpis] = await Promise.all([
    queueRepository.list(companyId, scope, query),
    queueRepository.kpis(companyId, scope, OLD_AFTER_DAYS),
    locationKpisOf(companyId, scope),
  ]);
  return {
    items: found.rows.map(toRequestDto),
    total: found.total,
    ...page,
    counts: typeCounts(found.byType),
    kpis: toKpis(kpis),
    locationKpis,
  };
}

// GET /client-changes/count: { pending } for the nav badge.
async function count(user, query) {
  const companyId = requireCompanyId(user, query.companyId);
  const scope = queueScope(user, await rulesFor(companyId));
  return { pending: scope ? await queueRepository.pendingCount(companyId, scope) : 0 };
}

// What deciding would do to visits: planned visits that go (removal) or stay, and the
// monthly visits needed before and after a category change.
async function effectOf(companyId, row, account) {
  const planned = await infoRepository.futureVisitDates(companyId, row.account_id);
  const from = account ? account.category_visits ?? null : null;
  const categoryChange = row.request_type === T.EDIT && row.changes && row.changes.categoryId;
  const to = categoryChange
    ? await infoRepository.categoryVisits(companyId, row.changes.categoryId.to) : from;
  return { plannedVisitsAffected: planned, visitsNeededFrom: from, visitsNeededTo: to };
}

async function historyOf(companyId, accountId) {
  const [decided, stats] = await Promise.all([
    requestRepository.decidedForAccount(companyId, accountId),
    infoRepository.visitStats(companyId, accountId),
  ]);
  return {
    requests: decided.map(toRequestDto),
    visitsLast6Months: stats.visits ?? 0,
    monthsWithVisits: stats.months ?? 0,
  };
}

// Possible duplicates of a NEW client, looked up again now.
function liveCandidates(companyId, row, account) {
  if (row.request_type !== T.NEW || !account) return [];
  return findCandidates(companyId, {
    name: account.name,
    phoneNumber: account.phone_number,
    areaId: account.area_id,
    clientTypeId: account.client_type_id,
    excludeAccountId: account.id,
  });
}

// Recent check-ins at the client of a LOCATION request, for the review drawer's diagram.
async function checkInsOf(companyId, request) {
  if (!request.location) return [];
  const rows = await locationRepository.recentCheckIns(
    companyId,
    request.client.id,
    CHECK_INS_SHOWN,
  );
  return toCheckIns(rows, request.location);
}

// GET /client-changes/:id: the requester or someone who decides it.
async function detail(user, id, requestedCompanyId) {
  const companyId = requireCompanyId(user, requestedCompanyId);
  const row = await requestRepository.findById(companyId, id);
  if (!row) throw notFound();
  const decides = await mayDecide(user, companyId, row.requested_by, await rulesFor(companyId));
  if (!decides && row.requested_by !== user.id) throw notFound();
  const account = await dataRepository.findAccount(companyId, row.account_id);
  const request = toRequestDto(row);
  const [candidates, effect, history, checkIns] = await Promise.all([
    liveCandidates(companyId, row, account),
    effectOf(companyId, row, account),
    historyOf(companyId, row.account_id),
    checkInsOf(companyId, request),
  ]);
  return {
    request,
    mayDecide: decides && row.status === "PENDING",
    client: toClientDto(account),
    candidates,
    effect,
    history,
    checkIns,
  };
}

module.exports = {
  list, count, detail, effectOf,
};
