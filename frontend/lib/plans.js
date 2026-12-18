// API calls for plans and each company's modules (SUPER_ADMIN only). Each returns the
// response's data.
import { api } from "@/lib/apiClient";

const unwrap = (res) => res.data.data;

export const MODULE_GROUPS = Object.freeze([
  { key: "CORE", label: "Core · always on" },
  { key: "FIELD_WORK", label: "Field work" },
  { key: "HR", label: "HR" },
  { key: "INSIGHTS", label: "Insights & tools" },
]);

// Icon names for the module cards (mapped to Tabler icons in components/iconMap.js).
export const MODULE_ICONS = Object.freeze({
  PEOPLE: "group",
  CLIENTS: "storefront",
  VISITS: "task_alt",
  VISIT_PLANS: "calendar_month",
  TERRITORY: "map",
  DAILY_REPORTS: "description",
  TOUR_PROGRAMS: "edit_calendar",
  ATTENDANCE: "fingerprint",
  LEAVES: "event_busy",
  EXPENSES: "receipt_long",
  REPORTS: "bar_chart",
  TEAM_LEVELS: "account_tree",
  EXCEL_IMPORT: "upload_file",
});

export const listPlans = async () => unwrap(await api.get("/plans"));
export const savePlan = async (id, body) => unwrap(id
  ? await api.put(`/plans/${id}`, body)
  : await api.post("/plans", body));

export const getCompanyModules = async (companyId) => unwrap(
  await api.get(`/companies/${companyId}/modules`),
);
export const saveCompanyModules = async (companyId, modules) => unwrap(
  await api.put(`/companies/${companyId}/modules`, { modules }),
);
export const resetCompanyModules = async (companyId) => unwrap(
  await api.post(`/companies/${companyId}/modules/reset`),
);
export const changeCompanyPlan = async (companyId, plan) => unwrap(
  await api.put(`/companies/${companyId}/plan`, { plan }),
);

// ₹ 149 / user / month; "Custom price" when none is set.
export function priceLabel(plan) {
  if (plan.pricePerUser === null || plan.pricePerUser === undefined) return "Custom price";
  const amount = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 })
    .format(plan.pricePerUser);
  return `₹ ${amount}`;
}

export function userLimitLabel(plan) {
  return plan.userLimit ? `Up to ${plan.userLimit} users` : "Unlimited users";
}

// "In plan", "Added for this company" or "Removed for this company" for a module card.
export function moduleSource(module) {
  if (module.core) return { text: "Always included", tone: "muted" };
  if (module.enabled === module.inPlan) {
    return { text: module.inPlan ? "In plan" : "Not in plan", tone: "muted" };
  }
  return module.enabled
    ? { text: "Added for this company", tone: "warning" }
    : { text: "Removed for this company", tone: "warning" };
}

// Every module and the groups they are shown in: { groups, modules }.
export const getModuleCatalog = async () => unwrap(await api.get("/plans/modules"));
