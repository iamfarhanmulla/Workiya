// The manager's Daily reports list: tabs, filters -> API query, and the cell texts the table
// and the CSV share.
import { fmtKm, fmtMinutes } from "@/lib/workDays";
import { rangeDates } from "@/components/days/dayFormat";

export const PAGE_SIZE = 15;
// The API sends at most 200 rows a page; the export reads page after page up to EXPORT_MAX.
export const EXPORT_PAGE_SIZE = 200;
export const EXPORT_MAX = 5000;

// Every row of a paged list, page after page, up to max rows. fetchPage(page, pageSize) ->
// { items, total }. Returns { items, total, capped } (capped: more rows than max exist).
export async function fetchAllPages(fetchPage, pageSize = EXPORT_PAGE_SIZE, max = EXPORT_MAX) {
  const items = [];
  let total = 0;
  for (let page = 1; items.length < max; page += 1) {
    // eslint-disable-next-line no-await-in-loop -- pages are read one after the other
    const data = await fetchPage(page, pageSize);
    const rows = data?.items || [];
    total = Number(data?.total ?? rows.length);
    items.push(...rows);
    if (rows.length < pageSize || items.length >= total) break;
  }
  const kept = items.slice(0, max);
  return { items: kept, total, capped: total > kept.length };
}

export const TABS = Object.freeze([
  { key: "TO_REVIEW", label: "To review" },
  { key: "SENT_BACK", label: "Sent back" },
  { key: "APPROVED", label: "Approved" },
  { key: "NOT_SENT", label: "Not sent yet" },
  { key: "ALL", label: "All" },
]);

export const NO_FILTERS = Object.freeze({
  search: "", range: "7d", branchId: "", dayTypeId: "", flagged: false,
});

// tab + filters + page -> GET /days params (empty filters are left out).
export function toQuery(tab, filters, page, today = new Date()) {
  const params = {
    tab, ...rangeDates(filters.range, today), page, pageSize: PAGE_SIZE,
  };
  if (filters.search.trim()) params.search = filters.search.trim();
  if (filters.branchId) params.branchId = filters.branchId;
  if (filters.dayTypeId) params.dayTypeId = filters.dayTypeId;
  if (filters.flagged) params.flagged = true;
  return params;
}

// The ids "Approve selected" starts with: the reports without any flag.
export function unflaggedIds(items = []) {
  return items.filter((d) => !d.flags?.length).map((d) => d.id);
}

// "10 · 8/9 plan", "4" or "—" (a day with no visits expected and none done).
export function visitsText(day) {
  const v = day.visits || {};
  if (v.planned > 0) return `${v.done} · ${v.plannedDone}/${v.planned} plan`;
  if (v.done > 0 || day.dayType?.visitsExpected) return String(v.done ?? 0);
  return "—";
}

// "42.6 km · Bike", "12.0 km" or "—".
export function travelText(day) {
  if (day.km === null || day.km === undefined) return day.travelMode?.name || "—";
  return [fmtKm(day.km), day.travelMode?.name].filter(Boolean).join(" · ");
}

// Columns of the CSV export (the current filter, every page).
export const CSV_COLUMNS = Object.freeze([
  { label: "Date", value: (d) => d.date },
  { label: "Person", value: (d) => d.user?.name },
  { label: "Designation", value: (d) => d.user?.designation },
  { label: "HQ", value: (d) => d.user?.branch },
  { label: "Day type", value: (d) => d.dayType?.name },
  { label: "Status", value: (d) => d.status },
  { label: "Worked", value: (d) => (d.workedMinutes == null ? "" : fmtMinutes(d.workedMinutes)) },
  { label: "Visits done", value: (d) => d.visits?.done },
  { label: "Planned", value: (d) => d.visits?.planned },
  { label: "Planned done", value: (d) => d.visits?.plannedDone },
  { label: "Extra", value: (d) => d.visits?.extra },
  { label: "Km", value: (d) => d.km },
  { label: "Travel mode", value: (d) => d.travelMode?.name },
  { label: "Flags", value: (d) => (d.flags || []).map((f) => f.text || f.code).join("; ") },
  { label: "Sent at", value: (d) => d.submittedAt },
]);
