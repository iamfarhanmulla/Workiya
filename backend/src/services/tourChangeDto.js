// Change request rows (repositories/tourChangeRequest) as the API's ChangeRequest.
const tourPlanData = require("../repositories/tourPlanData.repository");
const { toIso } = require("./dto/activity.dto");
const { REASONS, CHANGE_STATUSES } = require("../constants/tourRules");

function toPlanClientRow(row) {
  return {
    id: row.id,
    name: row.name,
    typeName: row.type_name ?? null,
    category: row.category ?? null,
    areaId: row.area_id ?? null,
    areaName: row.area_name ?? null,
  };
}

function beforeIds(row) {
  return (row.before_snapshot && row.before_snapshot.accountIds) || [];
}

function diffOf(row) {
  const before = new Set(beforeIds(row));
  const after = new Set(row.account_ids || []);
  return {
    added: [...after].filter((id) => !before.has(id)),
    removed: [...before].filter((id) => !after.has(id)),
  };
}

function beforeOf(row) {
  const snap = row.before_snapshot;
  if (!snap) return { dayType: "Not planned", areas: [], clients: 0 };
  return {
    dayType: snap.name,
    // Areas as { id, name } (this app) or plain names (demo data).
    areas: (snap.areas || []).map((a) => (typeof a === "string" ? a : a.name)),
    clients: (snap.accountIds || []).length,
  };
}

// access: { viewerId, today, mayDecide(row) -> boolean }.
function toChangeRequest(row, clientById, access) {
  const { added, removed } = diffOf(row);
  const pending = row.status === CHANGE_STATUSES.PENDING;
  const pick = (id) => clientById.get(id) || {
    id, name: "Unknown", typeName: null, category: null, areaId: null, areaName: null,
  };
  return {
    id: row.id,
    user: row.user_json,
    date: row.work_date,
    status: row.status,
    reasonCode: row.reason_code,
    reasonText: REASONS[row.reason_code] ?? row.reason_code,
    note: row.note ?? null,
    before: beforeOf(row),
    after: {
      dayType: row.after_day_type,
      areas: row.after_area_names || [],
      clients: (row.account_ids || []).length,
    },
    added: added.map(pick),
    removed: removed.map(pick),
    moveRemovedTo: row.move_removed_to ?? null,
    createdAt: toIso(row.created_at),
    decidedBy: row.decided_json ?? null,
    decidedAt: toIso(row.decided_at),
    decisionNote: row.decision_note ?? null,
    canDecide: pending && row.work_date >= access.today && access.mayDecide(row),
    canCancel: pending && row.user_id === access.viewerId,
  };
}

async function toChangeRequests(companyId, rows, access) {
  const ids = new Set();
  rows.forEach((row) => {
    beforeIds(row).forEach((id) => ids.add(id));
    (row.account_ids || []).forEach((id) => ids.add(id));
  });
  const clients = await tourPlanData.accountsByIds(companyId, [...ids]);
  const clientById = new Map(clients.map((c) => [c.id, toPlanClientRow(c)]));
  return rows.map((row) => toChangeRequest(row, clientById, access));
}

module.exports = { toChangeRequests, toChangeRequest, diffOf };
