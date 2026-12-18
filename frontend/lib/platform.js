// The Super Admin dashboard and Companies list: what needs attention, company status, and the
// overview API call. Company rows come from GET /companies (PascalCase); each has Modules,
// Attention [{ type, ... }] and Health (see backend services/companyHealth.js).
import { api } from "@/lib/apiClient";

export const getOverview = async () => (await api.get("/platform/overview")).data.data;

export const resendInvite = (userId) => api.post(`/invites/${userId}/resend`);

// Status pill per Health: label, pill tone, icon.
export const HEALTH = Object.freeze({
  ACTIVE: { label: "Active", tone: "completed", icon: "check" },
  INVITED: { label: "Admin invited", tone: "primary", icon: "mail" },
  INVITE_EXPIRED: { label: "Invite expired", tone: "pending", icon: "schedule" },
  NO_ADMIN: { label: "No admin", tone: "missed", icon: "person_off" },
  INACTIVE: { label: "Inactive", tone: "cancelled", icon: "block" },
});

export const INDUSTRY_LABELS = Object.freeze({
  PHARMA: "Pharma",
  FMCG: "FMCG",
  FIELD_SERVICE: "Field service",
  FINANCE: "Finance",
  GENERAL: "General",
});

export const MODULE_SHORT = Object.freeze({
  VISIT_PLANS: "Visit plans",
  TERRITORY: "Territory",
  DAILY_REPORTS: "Daily reports",
  TOUR_PROGRAMS: "Monthly plans",
  ATTENDANCE: "Attendance",
  LEAVES: "Leaves",
  EXPENSES: "Expenses",
  REPORTS: "Reports",
  TEAM_LEVELS: "Team levels",
  EXCEL_IMPORT: "Excel import",
});

// What a Needs attention row says and its fix: { icon, title, detail, fix: { label, kind } }.
// kind: "resend" (resend the admin invite), "users" (add an admin), "modules" (change plan),
// "open" (the company's page).
const ATTENTION = Object.freeze({
  NO_ADMIN: () => ({
    icon: "person_off",
    title: "has no Company Admin",
    detail: "Managers there have no one to report to",
    fix: { label: "Add admin", kind: "users" },
  }),
  INVITE_EXPIRED: () => ({
    icon: "schedule",
    title: "admin invite expired",
    detail: "The Company Admin never set a password",
    fix: { label: "Resend", kind: "resend" },
  }),
  QUIET: (item) => ({
    icon: "bedtime",
    title: item.days === null ? "has never been used" : `quiet for ${item.days} days`,
    detail: "Nobody has signed in",
    fix: { label: "Open", kind: "open" },
  }),
  NEAR_LIMIT: (item) => ({
    icon: "groups",
    title: `at ${item.seats} of ${item.limit} users`,
    detail: "Close to the plan's user limit",
    fix: { label: "Change plan", kind: "modules" },
  }),
});

export function attentionText(item) {
  return (ATTENTION[item.type] || ATTENTION.NEAR_LIMIT)(item);
}

// Every attention row across companies: [{ key, company, item }], companies in list order.
export function attentionRows(companies) {
  return companies.flatMap((company) => (company.Attention || []).map((item) => ({
    key: `${company.Id}:${item.type}`, company, item,
  })));
}

const DAY_MS = 24 * 60 * 60 * 1000;
const startOfDay = (value) => {
  const day = new Date(value);
  day.setHours(0, 0, 0, 0);
  return day;
};
const clock = (d) => d.toLocaleTimeString("en-IN", {
  hour: "2-digit", minute: "2-digit", hour12: false,
});

// "Today, 10:42", "Yesterday", "16 days ago" or "Never".
export function lastSeenLabel(iso, now = new Date()) {
  if (!iso) return "Never";
  const when = new Date(iso);
  const days = Math.round((startOfDay(now) - startOfDay(when)) / DAY_MS);
  if (days <= 0) return `Today, ${clock(when)}`;
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}
