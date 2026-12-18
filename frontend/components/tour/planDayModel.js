// Pure helpers for the Plan a day drawer: the form's first values, the client rows with how
// many visits each has and needs, the area chips, the suggested areas, the change diff and
// the body sent to the API. Every number comes from the clients endpoint and the program.
import { fmtShortDate } from "@/lib/tourPrograms";

export const MAX_CLIENTS = 50;

// The day type a new day starts with: the built-in field type, else the first field type.
function defaultType(dayTypes = []) {
  return (dayTypes.find((t) => t.code === "FIELD")
    || dayTypes.find((t) => t.visitsExpected) || dayTypes[0])?.id ?? null;
}

// First values of the form for a day. prefill { accountId, areaId } adds a client to plan.
export function initForm(day, dayTypes, prefill = null) {
  const planned = Boolean(day?.planned && day.dayType);
  const form = {
    dayTypeId: planned ? day.dayType.id : defaultType(dayTypes),
    areaIds: planned ? day.areas.map((a) => a.id) : [],
    accountIds: planned ? day.clients.map((c) => c.id) : [],
    jointUserId: day?.joint?.id ?? null,
    jointOn: Boolean(day?.joint),
    note: day?.note || "",
  };
  if (prefill?.accountId && !form.accountIds.includes(prefill.accountId)) {
    form.accountIds = [...form.accountIds, prefill.accountId];
  }
  if (prefill?.areaId && !form.areaIds.includes(prefill.areaId)) {
    form.areaIds = [...form.areaIds, prefill.areaId];
  }
  return form;
}

const hasTarget = (c) => c.needed !== null && c.needed !== undefined;

// One row per client: selected, visits on other days, count with this day, still needed.
export function clientRows(clients = [], accountIds = [], date = "") {
  const chosen = new Set(accountIds);
  return clients.map((c) => {
    const others = (c.plannedDates || []).filter((d) => d !== date);
    const selected = chosen.has(c.id);
    const count = others.length + (selected ? 1 : 0);
    return {
      client: c,
      selected,
      others,
      count,
      remaining: hasTarget(c) ? c.needed - others.length : null,
      needsVisits: hasTarget(c) && others.length < c.needed,
      full: !selected && hasTarget(c) && others.length >= c.needed,
    };
  });
}

// Most needed first (clients without a target last), then by name.
const byNeed = (a, b) => (b.remaining ?? -1e6) - (a.remaining ?? -1e6)
  || a.client.name.localeCompare(b.client.name);

// The rows the list shows: in the chosen areas (all clients when none is chosen) plus every
// selected client, then the "Needs visits" filter and the search.
export function visibleRows(rows, { areaIds = [], needsOnly = false, search = "" }) {
  const areas = new Set(areaIds);
  const q = search.trim().toLowerCase();
  const inArea = rows.filter((r) => r.selected || !areas.size || areas.has(r.client.areaId));
  const needs = inArea.filter((r) => r.selected || r.needsVisits);
  const shown = (needsOnly ? needs : inArea).filter((r) => !q || [
    r.client.name, r.client.category, r.client.areaName, r.client.typeName,
  ].some((v) => v && v.toLowerCase().includes(q)));
  return { rows: [...shown].sort(byNeed), needsCount: needs.length, allCount: inArea.length };
}

// The area chips: every area of my clients with how many still need a visit.
export function areaStats(areas = [], rows = []) {
  return areas.map((a) => ({
    ...a,
    toPlan: rows.filter((r) => r.client.areaId === a.id && r.needsVisits).length,
  }));
}

const RAD = Math.PI / 180;
const hasPlace = (a) => a?.latitude !== null && a?.latitude !== undefined
  && a?.longitude !== null && a?.longitude !== undefined;

// Great-circle distance between two { latitude, longitude } points, in km.
export function distanceKm(a, b) {
  const dLat = (b.latitude - a.latitude) * RAD;
  const dLng = (b.longitude - a.longitude) * RAD;
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(a.latitude * RAD) * Math.cos(b.latitude * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// The suggested areas: the one with most clients left to plan, then the nearest ones within
// farKm that still have some, up to maxAreas. [] when nothing is left to plan.
export function suggestAreas(stats = [], maxAreas = 2, farKm = 15) {
  const open = stats.filter((a) => a.toPlan > 0).sort((a, b) => b.toPlan - a.toPlan);
  if (!open.length) return [];
  const [best] = open;
  if (!hasPlace(best)) return [best];
  const near = open.slice(1).filter(hasPlace)
    .map((a) => ({ a, km: distanceKm(best, a) }))
    .filter((x) => x.km <= farKm)
    .sort((x, y) => x.km - y.km)
    .map((x) => x.a);
  return [best, ...near].slice(0, Math.max(1, maxAreas));
}

// "Jayanagar and Basavanagudi are next to each other and have the most clients left to plan."
export function suggestionText(areas) {
  if (!areas.length) return "";
  if (areas.length === 1) return `${areas[0].name} has the most clients left to plan.`;
  const names = areas.map((a) => a.name);
  const list = `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `${list} are close to each other and have the most clients left to plan.`;
}

// What the change adds and removes against the approved day (clients looked up by id).
export function changeDiff(day, accountIds, clientsById) {
  const before = new Set((day?.clients || []).map((c) => c.id));
  const after = new Set(accountIds);
  return {
    added: accountIds.filter((id) => !before.has(id))
      .map((id) => clientsById.get(id) || { id, name: `#${id}` }),
    removed: (day?.clients || []).filter((c) => !after.has(c.id)),
  };
}

const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

// Whether the form differs from the saved day.
export function formChanged(day, form, field) {
  const start = initForm(day, []);
  if (!day?.planned) return true;
  const placesChanged = !sameSet(form.areaIds, start.areaIds)
    || !sameSet(form.accountIds, start.accountIds);
  return form.dayTypeId !== start.dayTypeId
    || (field && placesChanged)
    || (form.jointOn ? form.jointUserId : null) !== start.jointUserId
    || form.note.trim() !== start.note.trim();
}

// The PUT body; a day type without visits sends no areas or clients.
export function saveBody(form, field) {
  return {
    dayTypeId: form.dayTypeId,
    areaIds: field ? form.areaIds : [],
    accountIds: field ? form.accountIds : [],
    jointUserId: form.jointOn ? form.jointUserId : null,
    note: form.note.trim(),
  };
}

// Where removed clients can go: later planned field days of the program.
export function moveTargets(program, date) {
  return (program?.days || [])
    .filter((d) => d.date > date && !d.past && d.planned && d.dayType?.visitsExpected)
    .map((d) => {
      const areas = d.areas?.length ? ` (${d.areas.map((a) => a.name).join(", ")})` : "";
      return { date: d.date, label: `${fmtShortDate(d.date)}${areas}` };
    });
}

// "3 of 4", "2 planned" for a client row, and the line under it.
export function needText(row) {
  const {
    client, selected, count, others,
  } = row;
  const head = hasTarget(client) ? `${count} of ${client.needed}` : `${count} planned`;
  let tail = "· no target";
  if (selected) tail = "with this day";
  else if (row.full) tail = "· enough";
  else if (hasTarget(client)) tail = "· needs more";
  return { head, tail, others };
}

const namesOf = (list = []) => list.map((a) => a.name).join(", ");
const box = (type, areas, count) => {
  const field = Boolean(type?.visitsExpected);
  return {
    title: (field && namesOf(areas)) || type?.name || "Not planned",
    sub: `${type?.name || "Not planned"}${field ? ` · ${count} clients` : ""}`,
  };
};

// The two boxes of a change request: the approved day and the change.
export function compareBoxes(day, type, chosenAreas, count) {
  return {
    before: box(day.dayType, day.areas, day.visits),
    after: box(type, chosenAreas, count),
  };
}

// The change request body. change: { reasonCode, note, moveTo }.
export function changeRequestBody({
  month, date, body, change, removed,
}) {
  return {
    month,
    date,
    dayTypeId: body.dayTypeId,
    areaIds: body.areaIds,
    accountIds: body.accountIds,
    jointUserId: body.jointUserId,
    dayNote: body.note,
    reasonCode: change.reasonCode,
    note: change.note.trim(),
    moveRemovedTo: removed && change.moveTo ? change.moveTo : null,
  };
}
