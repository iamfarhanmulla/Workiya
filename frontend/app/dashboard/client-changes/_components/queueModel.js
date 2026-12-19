// The approvers' Client changes list: tabs, the query, which rows can be approved together,
// the KPI tiles and the CSV. Only numbers the API sent.
import {
  changeRows, REQUEST_META, sentText, STATUS_META,
} from "@/lib/clientChanges";
import { checksText, KIND_META } from "@/lib/clientLocations";

export const PAGE_SIZE = 15;

export const TABS = Object.freeze([
  { key: "WAITING", label: "Waiting", status: "PENDING" },
  {
    key: "NEW", label: "New", status: "PENDING", type: "NEW",
  },
  {
    key: "EDIT", label: "Changes", status: "PENDING", type: "EDIT",
  },
  {
    key: "REMOVE", label: "Removals", status: "PENDING", type: "REMOVE",
  },
  {
    key: "LOCATION", label: "Locations", status: "PENDING", type: "LOCATION",
  },
  { key: "DONE", label: "Done", status: "DONE" },
]);

export const NO_FILTERS = Object.freeze({
  search: "", userId: "", clientTypeId: "", areaId: "", duplicatesOnly: false, kind: "",
});

// The GET /client-changes params for a tab, the filters and the page.
export function toQuery(tabKey, filters, page) {
  const tab = TABS.find((x) => x.key === tabKey) || TABS[0];
  const params = { status: tab.status, page, pageSize: PAGE_SIZE };
  if (tab.type) params.type = tab.type;
  ["userId", "clientTypeId", "areaId"].forEach((key) => {
    if (filters[key]) params[key] = filters[key];
  });
  if (filters.duplicatesOnly && tab.type !== "LOCATION") params.duplicatesOnly = "true";
  if (filters.kind && tab.type === "LOCATION") params.kind = filters.kind;
  if (filters.search.trim()) params.search = filters.search.trim();
  return params;
}

// The count on a tab chip: waiting ones from the KPIs; Done only while it is open.
export function tabCount(tabKey, data, openTab) {
  if (!data) return null;
  const k = data.kpis || {};
  if (tabKey === "WAITING") return k.waiting ?? 0;
  if (tabKey === "DONE") return openTab === "DONE" ? data.counts?.ALL ?? 0 : null;
  return k.waitingByType?.[tabKey] ?? 0;
}

// Only waiting requests without a possible duplicate (or, for a location, without weak GPS or a
// spot next to another client) can be approved together.
export const canPick = (item) => item.status === "PENDING" && !item.possibleDuplicate
  && !item.needsLook;

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// The four KPI tiles (StatTile props).
export function kpiTiles(kpis = {}) {
  const by = kpis.waitingByType || {};
  const done = kpis.doneThisMonth || { approved: 0, rejected: 0 };
  const oldest = kpis.oldestDays
    ? `Oldest: ${plural(kpis.oldestDays, "day", "days")}`
      + `${kpis.oldestNames?.length ? ` (${kpis.oldestNames.join(", ")})` : ""}`
    : "Nothing old";
  return [
    {
      key: "waiting",
      label: "Waiting for you",
      icon: "git-pull-request",
      value: kpis.waiting ?? 0,
      note: `${by.NEW ?? 0} new · ${plural(by.EDIT ?? 0, "change", "changes")}`
        + ` · ${plural(by.REMOVE ?? 0, "removal", "removals")}`,
    },
    {
      key: "old",
      label: "Waiting over 3 days",
      icon: "hourglass_top",
      tone: kpis.over3Days ? "warning" : undefined,
      iconTone: "or",
      value: kpis.over3Days ?? 0,
      note: oldest,
    },
    {
      key: "dups",
      label: "Possible duplicates",
      icon: "content_copy",
      tone: kpis.possibleDuplicates ? "danger" : undefined,
      iconTone: "rd",
      value: kpis.possibleDuplicates ?? 0,
      note: "Check these before approving",
    },
    {
      key: "done",
      label: "Done this month",
      icon: "check_circle",
      iconTone: "ok",
      value: done.approved + done.rejected,
      note: `${done.approved} approved · ${done.rejected} rejected`,
    },
  ];
}

// The people who sent requests, for the person filter, merged with the ones already known.
export function mergePeople(known, items = []) {
  const map = new Map(known.map((p) => [p.id, p]));
  items.forEach((i) => i.requestedBy && map.set(i.requestedBy.id, i.requestedBy));
  return [...map.values()].sort((a, b) => (a.name || "").localeCompare(b.name || ""));
}

// The bulk approve answer as a toast: { message, type }.
export function approveToast({ approved, skipped = [] }) {
  const n = Array.isArray(approved) ? approved.length : Number(approved || 0);
  const tail = skipped.length ? ` ${skipped.length} could not be approved.` : "";
  return { message: `Approved ${n}.${tail}`, type: skipped.length ? "warning" : "success" };
}

export const CSV_COLUMNS = Object.freeze([
  {
    label: "Request",
    value: (r) => KIND_META[r.location?.kind]?.label || REQUEST_META[r.type]?.label || r.type,
  },
  { label: "Client", value: (r) => r.client?.name },
  { label: "Type", value: (r) => r.client?.clientTypeName },
  { label: "Area", value: (r) => r.client?.areaName },
  {
    label: "What",
    value: (r) => {
      if (r.type === "LOCATION") return checksText(r.location).text;
      return r.type === "EDIT"
        ? changeRows(r.changes).map((c) => `${c.label}: ${c.from} -> ${c.to}`).join("; ")
        : r.removalReason || "";
    },
  },
  { label: "From", value: (r) => r.requestedBy?.name },
  { label: "Possible duplicate", value: (r) => (r.possibleDuplicate ? "Yes" : "") },
  { label: "Sent", value: (r) => sentText(r.sentAt) },
  { label: "Status", value: (r) => STATUS_META[r.status]?.label || r.status },
]);
