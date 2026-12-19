// Client change requests as the API returns them.
const { toIso, toNumber } = require("./dto/activity.dto");
const { toLocation } = require("./clientLocationDto");
const { REQUEST_STATUSES } = require("../constants/clientChanges");

const person = (id, name) => (id ? { id, name: name ?? null } : null);
const list = (value) => (Array.isArray(value) ? value : []);

// A client_change_requests row with REQUEST_SELECT's joins.
function toRequestDto(row) {
  const hint = list(row.duplicate_hint);
  const location = toLocation(row);
  return {
    id: row.id,
    type: row.request_type,
    status: row.status,
    source: row.source,
    client: {
      id: row.account_id,
      name: row.client_name,
      clientTypeId: row.client_type_id ?? null,
      clientTypeName: row.client_type_name ?? null,
      categoryId: row.category_id ?? null,
      categoryName: row.category_name ?? null,
      areaId: row.area_id ?? null,
      areaName: row.area_name ?? null,
      listStatus: row.list_status,
      isActive: Boolean(row.is_active),
    },
    requestedBy: person(row.requested_by, row.requester_name),
    changes: row.changes && typeof row.changes === "object" ? row.changes : {},
    reason: row.reason ?? null,
    removalReason: row.removal_reason ?? null,
    duplicateOf: person(row.duplicate_of_account_id, row.duplicate_of_name),
    candidates: hint,
    possibleDuplicate: hint.length > 0,
    visitCount: row.visit_count ?? 0,
    plannedVisits: { count: row.planned_count ?? 0, firstDate: row.planned_first ?? null },
    sentAt: toIso(row.created_at),
    ageDays: row.age_days ?? 0,
    decidedBy: person(row.decided_by, row.decider_name),
    decidedAt: toIso(row.decided_at),
    decisionNote: row.decision_note ?? null,
    appliedFields: Array.isArray(row.applied_fields) ? row.applied_fields : null,
    activityId: row.activity_id ?? null,
    location,
    needsLook: Boolean(location && location.checks.length > 0),
  };
}

// [{ status, n }] -> { PENDING: n, ..., ALL: total } with every status present.
function statusCounts(rows) {
  const counts = Object.fromEntries(Object.values(REQUEST_STATUSES).map((s) => [s, 0]));
  rows.forEach((r) => {
    counts[r.status] = r.n;
  });
  counts.ALL = rows.reduce((sum, r) => sum + r.n, 0);
  return counts;
}

// [{ request_type, n }] -> { NEW, EDIT, REMOVE, LOCATION, ALL }.
function typeCounts(rows) {
  const counts = {
    NEW: 0, EDIT: 0, REMOVE: 0, LOCATION: 0,
  };
  rows.forEach((r) => {
    counts[r.request_type] = r.n;
  });
  counts.ALL = counts.NEW + counts.EDIT + counts.REMOVE + counts.LOCATION;
  return counts;
}

// The queue's cards from clientChangeQueue.repository.kpis.
function toKpis(row) {
  const byType = row.by_type || {};
  return {
    waiting: row.waiting ?? 0,
    waitingByType: {
      NEW: byType.NEW ?? 0,
      EDIT: byType.EDIT ?? 0,
      REMOVE: byType.REMOVE ?? 0,
      LOCATION: byType.LOCATION ?? 0,
    },
    over3Days: row.over_days ?? 0,
    oldestDays: row.oldest_days ?? null,
    oldestNames: list(row.oldest_names).filter(Boolean),
    possibleDuplicates: row.duplicates ?? 0,
    doneThisMonth: { approved: row.approved_month ?? 0, rejected: row.rejected_month ?? 0 },
  };
}

// A client as the review drawer shows it (findAccount row).
function toClientDto(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    phoneNumber: row.phone_number ?? null,
    email: row.email ?? null,
    address: row.address ?? null,
    latitude: toNumber(row.latitude),
    longitude: toNumber(row.longitude),
    city: row.city ?? null,
    state: row.state ?? null,
    country: row.country ?? null,
    notes: row.notes ?? null,
    extraFields: row.extra_fields && typeof row.extra_fields === "object" ? row.extra_fields : {},
    clientTypeId: row.client_type_id ?? null,
    clientTypeName: row.client_type_name ?? null,
    categoryId: row.category_id ?? null,
    categoryName: row.category_name ?? null,
    areaId: row.area_id ?? null,
    areaName: row.area_name ?? null,
    listStatus: row.list_status,
    isActive: Boolean(row.is_active),
    createdAtUtc: toIso(row.created_at),
  };
}

module.exports = {
  toRequestDto, statusCounts, typeCounts, toKpis, toClientDto,
};
