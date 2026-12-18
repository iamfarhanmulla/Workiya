// Pure, deterministic auto-fill for a monthly plan (tour program).
//
// autoFill({ dates, clients, areas, planned, rules }) -> [{ date, areaIds, accountIds }]
//   dates   = ['YYYY-MM-DD'] empty working dates, in order
//   clients = [{ id, name, areaId|null, needed|null, categorySort }]
//   areas   = [{ id, latitude|null, longitude|null }] (area centres)
//   planned = Map(accountId -> ['YYYY-MM-DD', ...]) already in the program
//   rules   = { autoFillMaxAreas, maxVisitsPerDay, farAreaKm, workingDays }
//
// For each date: the area with the most remaining need, then the nearest areas (by centre)
// within farAreaKm that still have need, up to autoFillMaxAreas. Clients from those areas are
// added with the highest remaining need first, then category sort order, skipping a client
// planned within the last floor(workingDays / needed) - 1 days when possible. Clients without
// an area form one group. Dates that would get no client are left out of the result.
const { distanceMeters } = require("./geo");

const DAY_MS = 86400000;
const NO_AREA = "none";

function dayNumber(date) {
  return Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
}

function groupKey(areaId) {
  return areaId == null ? NO_AREA : String(areaId);
}

function buildState(clients, planned) {
  return clients
    .filter((c) => c.needed != null && Number(c.needed) > 0)
    .map((c) => {
      const dates = [...(planned.get(c.id) || [])];
      return {
        client: c,
        key: groupKey(c.areaId),
        remaining: Number(c.needed) - dates.length,
        days: dates.map(dayNumber),
      };
    });
}

function centresOf(areas) {
  const map = new Map();
  areas.forEach((a) => {
    if (a.latitude != null && a.longitude != null) {
      map.set(String(a.id), { lat: Number(a.latitude), lng: Number(a.longitude) });
    }
  });
  return map;
}

function needByGroup(state) {
  const need = new Map();
  state.forEach((s) => {
    if (s.remaining > 0) need.set(s.key, (need.get(s.key) || 0) + s.remaining);
  });
  return need;
}

function compareKeys(a, b) {
  if (a === NO_AREA) return 1;
  if (b === NO_AREA) return -1;
  return Number(a) - Number(b);
}

function pickGroups(need, centres, rules) {
  const keys = [...need.keys()].sort((a, b) => need.get(b) - need.get(a) || compareKeys(a, b));
  if (keys.length === 0) return [];
  const first = keys[0];
  const origin = centres.get(first);
  const maxAreas = Math.max(1, Number(rules.autoFillMaxAreas) || 1);
  if (!origin || maxAreas === 1) return [first];
  const limitM = Number(rules.farAreaKm) * 1000;
  const near = keys.slice(1)
    .filter((k) => centres.has(k))
    .map((k) => {
      const c = centres.get(k);
      return { k, d: distanceMeters(origin.lat, origin.lng, c.lat, c.lng) };
    })
    .filter((x) => x.d <= limitM)
    .sort((a, b) => a.d - b.d || compareKeys(a.k, b.k));
  return [first, ...near.slice(0, maxAreas - 1).map((x) => x.k)];
}

function isRecent(s, day, workingDays) {
  const gap = Math.floor(workingDays / Number(s.client.needed)) - 1;
  if (gap <= 0) return false;
  return s.days.some((d) => d !== day && Math.abs(day - d) <= gap);
}

function compareCandidates(a, b) {
  return b.remaining - a.remaining
    || (Number(a.client.categorySort) || 0) - (Number(b.client.categorySort) || 0)
    || String(a.client.name).localeCompare(String(b.client.name))
    || a.client.id - b.client.id;
}

function chooseClients(state, groups, day, rules) {
  const limit = Math.max(0, Number(rules.maxVisitsPerDay) || 0);
  const candidates = state
    .filter((s) => s.remaining > 0 && groups.includes(s.key) && !s.days.includes(day))
    .sort(compareCandidates);
  const workingDays = Number(rules.workingDays) || 0;
  const fresh = candidates.filter((s) => !isRecent(s, day, workingDays));
  const recent = candidates.filter((s) => isRecent(s, day, workingDays));
  return [...fresh, ...recent].slice(0, limit);
}

function autoFill({
  dates, clients, areas, planned, rules,
}) {
  const state = buildState(clients || [], planned || new Map());
  const centres = centresOf(areas || []);
  const result = [];
  (dates || []).forEach((date) => {
    const groups = pickGroups(needByGroup(state), centres, rules);
    if (groups.length === 0) return;
    const day = dayNumber(date);
    const chosen = chooseClients(state, groups, day, rules);
    if (chosen.length === 0) return;
    chosen.forEach((s) => {
      Object.assign(s, { remaining: s.remaining - 1 });
      s.days.push(day);
    });
    const areaIds = groups
      .filter((k) => k !== NO_AREA && chosen.some((s) => s.key === k))
      .map(Number);
    result.push({ date, areaIds, accountIds: chosen.map((s) => s.client.id) });
  });
  return result;
}

module.exports = { autoFill };
