// Soft checks of a monthly plan (pure). They never stop sending and are never stored.
// day: { date, past, weekOff, planned, fieldDay, holiday, clients: [], areas: [{id, name}] }
// centres: Map(areaId -> { lat, lng }) (the average place of the area's clients).
const { distanceMeters } = require("./geo");
const { WARNING_CODES: W } = require("../constants/tourRules");

const warning = (code, date, text, extra = {}) => ({
  code, date, text, ...extra,
});

function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}

// The two areas of the day farthest apart, when more than farAreaKm.
function farPair(areas, centres, farAreaKm) {
  let best = null;
  const placed = areas.filter((a) => centres.has(a.id));
  placed.forEach((a, i) => placed.slice(i + 1).forEach((b) => {
    const p = centres.get(a.id);
    const q = centres.get(b.id);
    const km = distanceMeters(p.lat, p.lng, q.lat, q.lng) / 1000;
    if (km > farAreaKm && (!best || km > best.km)) best = { a, b, km };
  }));
  return best;
}

function fieldDayWarnings(day, centres, rules) {
  const list = [];
  const visits = day.clients.length;
  if (visits > rules.maxVisitsPerDay) {
    list.push(warning(W.DAY_TOO_MANY, day.date, `${plural(visits, "visit", "visits")} planned, `
      + `more than ${rules.maxVisitsPerDay} a day`));
  }
  if (visits < rules.minVisitsPerDay) {
    list.push(warning(W.DAY_TOO_FEW, day.date, `${plural(visits, "visit", "visits")} planned, `
      + `fewer than ${rules.minVisitsPerDay} a day`));
  }
  if (day.areas.length > rules.autoFillMaxAreas) {
    list.push(warning(W.DAY_TOO_MANY_AREAS, day.date, `${plural(day.areas.length, "area", "areas")}`
      + `, more than ${rules.autoFillMaxAreas} a day`));
  }
  const far = farPair(day.areas, centres, rules.farAreaKm);
  if (far) {
    list.push(warning(W.AREAS_FAR, day.date, `Areas about ${Math.round(far.km)} km apart: `
      + `${far.a.name}, ${far.b.name}`));
  }
  return list;
}

function dayWarnings(day, centres, rules, today) {
  if (day.weekOff) return [];
  if (!day.planned) {
    return day.date >= today ? [warning(W.DAY_NOT_PLANNED, day.date, "Day not planned")] : [];
  }
  return day.fieldDay ? fieldDayWarnings(day, centres, rules) : [];
}

// client: { id, name, needed, categoryId, assigned }; plannedDates: Map(accountId -> dates).
function topCategoryWarnings(clients, plannedDates, rules) {
  const top = new Set(rules.topCategoryIds || []);
  if (top.size === 0) return [];
  return clients
    .filter((c) => c.assigned && c.needed != null && top.has(c.categoryId))
    .map((c) => ({ c, planned: (plannedDates.get(c.id) || []).length }))
    .filter(({ c, planned }) => planned < c.needed)
    .map(({ c, planned }) => warning(W.TOP_CATEGORY_SHORT, null, `${c.name}: ${planned} of `
      + `${c.needed} visits planned`, { accountId: c.id }));
}

function monthWarnings({
  fieldDays, coverage, clients, plannedDates, rules,
}) {
  const list = [];
  if (fieldDays < rules.minFieldDays) {
    list.push(warning(W.FEW_FIELD_DAYS, null, `${plural(fieldDays, "field day", "field days")}`
      + `, fewer than ${rules.minFieldDays}`));
  }
  if (coverage.pct !== null && coverage.pct < rules.minCoveragePct) {
    list.push(warning(W.LOW_COVERAGE, null, `Coverage ${coverage.pct}%, below `
      + `${rules.minCoveragePct}%`));
  }
  return [...list, ...topCategoryWarnings(clients, plannedDates, rules)];
}

// -> { byDate: Map(date -> [Warning]), all: [Warning] } (day warnings in date order first).
function warningsOf({
  days, centres, rules, today, coverage, clients, plannedDates,
}) {
  const byDate = new Map();
  const all = [];
  days.forEach((day) => {
    const list = dayWarnings(day, centres, rules, today);
    byDate.set(day.date, list);
    all.push(...list);
  });
  const fieldDays = days.filter((d) => d.planned && d.fieldDay).length;
  all.push(...monthWarnings({
    fieldDays, coverage, clients, plannedDates, rules,
  }));
  return { byDate, all };
}

module.exports = { warningsOf, farPair };
