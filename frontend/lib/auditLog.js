// The audit log (SUPER_ADMIN): API calls and how entries are shown in plain words.
import { api } from "@/lib/apiClient";

const unwrap = (res) => res.data.data;

export const PAGE_SIZE = 15;

export const RANGES = Object.freeze([
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "all", label: "All time" },
]);

export const ROLE_LABELS = Object.freeze({
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Company Admin",
  MANAGER: "Manager",
  EMPLOYEE: "Employee",
});

// The start of a range as an ISO time (local midnight for "today"); null for all time.
export function rangeStart(range, now = new Date()) {
  if (range === "all") return null;
  const start = new Date(now);
  if (range === "today") {
    start.setHours(0, 0, 0, 0);
    return start.toISOString();
  }
  start.setDate(start.getDate() - Number.parseInt(range, 10));
  return start.toISOString();
}

// filters: { search, companyId, event ("CATEGORY:KEY" or "EVENT:CODE"), range }.
export function toQuery(filters, page) {
  const [kind, value] = (filters.event || "").split(":");
  const params = {
    page,
    search: filters.search?.trim() || undefined,
    companyId: filters.companyId || undefined,
    category: kind === "CATEGORY" ? value : undefined,
    eventType: kind === "EVENT" ? value : undefined,
    from: rangeStart(filters.range) || undefined,
  };
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined));
}

export const listAuditLog = async (params) => unwrap(await api.get("/audit-logs", { params }));
export const getAuditEvents = async () => unwrap(await api.get("/audit-logs/events"));

// Saves the matching entries as a CSV file in the browser.
export async function downloadAuditCsv(params) {
  const { page, ...filters } = params;
  const res = await api.get("/audit-logs/export", { params: filters, responseType: "blob" });
  const url = URL.createObjectURL(res.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = `workiya-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const time = (d) => d.toLocaleTimeString("en-IN", {
  hour: "2-digit", minute: "2-digit", hour12: false,
});
const sameDay = (a, b) => a.toDateString() === b.toDateString();

// "Today, 10:12", "Yesterday, 18:40", "3 Dec, 09:15" or "3 Dec 2025".
export function whenLabel(iso, now = new Date()) {
  const d = new Date(iso);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return `Today, ${time(d)}`;
  if (sameDay(d, yesterday)) return `Yesterday, ${time(d)}`;
  const sameYear = d.getFullYear() === now.getFullYear();
  const date = d.toLocaleDateString("en-IN", {
    day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }),
  });
  return sameYear ? `${date}, ${time(d)}` : date;
}

// "COMPANY_PLAN_CHANGED" -> "Company plan changed".
export function eventLabel(code) {
  const words = code.toLowerCase().replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// "firstName" -> "first name"; module keys "EXCEL_IMPORT" -> "excel import".
const fieldLabel = (key) => key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ")
  .toLowerCase();

function show(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "on" : "off";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

// [{ field, before, after }] for every field in either value (both shown as text).
export function changeRows(oldValue, newValue) {
  const before = isObject(oldValue) ? oldValue : {};
  const after = isObject(newValue) ? newValue : {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return keys.map((key) => ({
    field: fieldLabel(key), before: show(before[key]), after: show(after[key]),
  }));
}

// "field: before → after" for the fields that changed, at most three.
function changedSummary(item) {
  const rows = changeRows(item.oldValue, item.newValue).filter((r) => r.before !== r.after);
  if (rows.length === 0) return null;
  const parts = rows.slice(0, 3).map((r) => (r.before === "—"
    ? `${r.field}: ${r.after}` : `${r.field}: ${r.before} → ${r.after}`));
  return rows.length > 3 ? `${parts.join(" · ")} · +${rows.length - 3} more` : parts.join(" · ");
}

const who = (item) => item.targetName || (item.entityId ? `#${item.entityId}` : "");

const roleName = (role) => ROLE_LABELS[role] || role;

function failedSignIn(item) {
  const reason = item.newValue?.reason ? ` · ${fieldLabel(item.newValue.reason)}` : "";
  return `Sign-in failed${reason}${item.targetName ? ` (${item.targetName})` : ""}`;
}

function invited(item) {
  const role = item.newValue?.role ? ` as ${roleName(item.newValue.role)}` : "";
  return `Invited ${item.targetName || item.newValue?.email || "someone"}${role}`;
}

const SPECIFIC = Object.freeze({
  AUTH_LOGIN_SUCCESS: () => "Signed in",
  AUTH_LOGOUT: () => "Signed out",
  AUTH_LOGIN_FAILED: failedSignIn,
  USER_INVITED: invited,
  USER_CREATED: (item) => `Added ${who(item)}`,
  USER_DELETED: (item) => `Deleted ${item.oldValue?.email || who(item)}`,
  COMPANY_CREATED: (item) => `Added ${item.newValue?.name || "a company"}`
    + `${item.newValue?.plan ? ` · plan ${item.newValue.plan}` : ""}`,
  COMPANY_DELETED: (item) => `Deleted ${item.oldValue?.name || "the company"}`,
  COMPANY_PLAN_CHANGED: (item) => `Plan ${item.oldValue?.plan} → ${item.newValue?.plan}`,
  MISSED_VISITS_MARKED: (item) => `${item.newValue?.count ?? 0} visits marked missed`,
  NIGHTLY_JOB_RAN: (item) => `Nightly job ran · ${item.newValue?.marked ?? 0} visits marked missed`,
  AUDIT_LOG_EXPORTED: (item) => `${item.newValue?.rows ?? 0} entries exported`,
});

// One line saying what happened, for the table.
export function describe(item) {
  const specific = SPECIFIC[item.eventType];
  if (specific) return specific(item);
  const summary = changedSummary(item);
  if (summary) return summary;
  return [item.entityType, who(item)].filter(Boolean).join(" ");
}
