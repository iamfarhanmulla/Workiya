// Row mappers of monthly plans (tour programs): clients, day types, comments, history.
const { toIso } = require("./activity.dto");

// A clientsFor() row as the internal client the plan maths use.
function toClient(row) {
  return {
    id: row.id,
    name: row.name,
    typeName: row.type_name ?? null,
    typeCode: row.type_code ?? null,
    typePlural: row.type_plural ?? null,
    typeSort: row.type_sort ?? null,
    category: row.category ?? null,
    categoryId: row.category_id ?? null,
    categorySort: row.category_sort ?? null,
    categoryColor: row.category_color ?? null,
    visitsEach: row.visits_each ?? null,
    areaId: row.area_id ?? null,
    areaName: row.area_name ?? null,
    needed: row.needed ?? null,
    assigned: Boolean(row.assigned),
  };
}

// A findDays() row's day type as the API's DayType.
function toDayTypeOfRow(row) {
  return {
    id: row.day_type_id,
    code: row.dt_code ?? null,
    name: row.dt_name,
    icon: row.dt_icon ?? null,
    countsAs: row.dt_counts_as,
    visitsExpected: Boolean(row.dt_visits_expected),
    locationNeeded: Boolean(row.dt_location_needed),
    shownToReps: Boolean(row.dt_shown_to_reps),
    sortOrder: row.dt_sort_order,
  };
}

function toComment(row, viewerId) {
  return {
    id: row.id,
    date: row.work_date,
    body: row.body,
    by: row.by_json ?? null,
    at: toIso(row.created_at),
    canDelete: row.created_by === viewerId,
  };
}

// Events newest first; a run of DAY_SAVED rows becomes one "N days edited" row.
function toHistory(rows) {
  const out = [];
  rows.forEach((row) => {
    const last = out[out.length - 1];
    if (row.event === "DAY_SAVED" && last && last.event === "DAY_SAVED"
      && (last.by && last.by.id) === (row.by_json && row.by_json.id)) {
      last.count += 1;
      last.note = `${last.count} days edited`;
      last.date = null;
      return;
    }
    out.push({
      event: row.event,
      at: toIso(row.created_at),
      by: row.by_json ?? null,
      note: row.note ?? null,
      date: row.work_date ?? null,
      count: 1,
    });
  });
  return out.map(({ count, ...item }) => item);
}

function centresMap(rows) {
  const map = new Map();
  rows.forEach((row) => {
    if (row.latitude != null && row.longitude != null) {
      map.set(row.id, { lat: Number(row.latitude), lng: Number(row.longitude) });
    }
  });
  return map;
}

module.exports = {
  toClient, toDayTypeOfRow, toComment, toHistory, centresMap,
};
