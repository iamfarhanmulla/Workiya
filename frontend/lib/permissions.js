// Role access (SUPER_ADMIN): what a company's Managers and Employees may do per module.
import { api } from "@/lib/apiClient";

const unwrap = (res) => res.data.data;

export const ACTIONS = Object.freeze(["VIEW", "ADD", "EDIT", "DELETE", "APPROVE"]);

export const ACTION_LABELS = Object.freeze({
  VIEW: "View", ADD: "Add", EDIT: "Edit", DELETE: "Delete", APPROVE: "Approve",
});

export const SCOPE_LABELS = Object.freeze({ OWN: "Own", TEAM: "Team", COMPANY: "Company" });

export const ROLE_CHOICES = Object.freeze([
  { value: "ADMIN", label: "Company Admin" },
  { value: "MANAGER", label: "Manager" },
  { value: "EMPLOYEE", label: "Employee" },
]);

export const roleLabel = (role) => ROLE_CHOICES.find((r) => r.value === role)?.label || role;

const MODULE_NAMES = Object.freeze({
  CLIENTS: "Clients",
  VISITS: "Visits & activities",
  VISIT_PLANS: "Visit plans",
  REPORTS: "Reports",
  PEOPLE: "People",
  TERRITORY: "Territory",
  DAILY_REPORTS: "Daily reports",
  ATTENDANCE: "Attendance",
  TOUR_PROGRAMS: "Monthly plans",
});

const base = (companyId) => `/companies/${companyId}/permissions`;

export const getGrid = async (companyId, role) => unwrap(
  await api.get(base(companyId), { params: { role } }),
);
export const saveGrid = async (companyId, role, modules) => unwrap(
  await api.put(base(companyId), { role, modules }),
);
export const resetGrid = async (companyId, role) => unwrap(
  await api.post(`${base(companyId)}/reset`, { role }),
);
export const copyAccess = async (companyId, fromCompanyId) => unwrap(
  await api.post(`${base(companyId)}/copy`, { fromCompanyId }),
);
export const getPermissionHistory = async (companyId, page) => unwrap(
  await api.get(`${base(companyId)}/history`, { params: { page } }),
);

const sameList = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

// Whether a row of the grid differs from the default access.
export function differsFromDefault(row) {
  return !sameList(row.granted, row.defaults.actions) || row.scope !== row.defaults.scope;
}

// What changed in one module: "Reports: View removed · whose data Team → Company".
function moduleChange(key, before, after) {
  const parts = [];
  const added = after.actions.filter((a) => !before.actions.includes(a));
  const removed = before.actions.filter((a) => !after.actions.includes(a));
  if (added.length) parts.push(`${added.map((a) => ACTION_LABELS[a]).join(", ")} added`);
  if (removed.length) parts.push(`${removed.map((a) => ACTION_LABELS[a]).join(", ")} removed`);
  if (before.scope !== after.scope) {
    parts.push(`whose data ${SCOPE_LABELS[before.scope]} → ${SCOPE_LABELS[after.scope]}`);
  }
  return `${MODULE_NAMES[key] || key}: ${parts.join(", ")}`;
}

// One line for a Change history entry. companyName(id): a company's name, for copies.
export function describeChange(entry, companyName = (id) => `company ${id}`) {
  if (entry.eventType === "PERMISSIONS_COPIED") {
    return `Copied from ${companyName(entry.newValue?.fromCompanyId)}`;
  }
  const before = entry.oldValue || {};
  const after = entry.newValue || {};
  const keys = Object.keys(after).filter((k) => k !== "role");
  const changes = keys.map((k) => moduleChange(k, before[k], after[k]));
  const prefix = entry.eventType === "PERMISSIONS_RESET" ? "Reset to defaults · " : "";
  return `${roleLabel(after.role)} · ${prefix}${changes.join(" · ")}`;
}
