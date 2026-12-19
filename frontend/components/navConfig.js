import { canWith } from "@/lib/accessDefaults";

// Top navigation per role. An entry is a link { label, href } or a group
// { label, items } shown as a dropdown. Hiding a link is only a convenience;
// the API still enforces what each role may read or change.

export const SETTINGS_ROLES = ["SUPER_ADMIN", "ADMIN"];
export const ACTIVITY_CREATORS = ["SUPER_ADMIN", "ADMIN", "MANAGER"];

export const SETTINGS_LINKS = [
  { label: "Settings", href: "/dashboard/settings", icon: "tune" },
  { label: "Billing & plan", href: "/dashboard/billing", icon: "credit_card" },
];

const TEAM_STRUCTURE = { label: "Team structure", href: "/dashboard/team" };

// features: the company's optional features (territory, teamLevels); see useCompanySetup.
function people(features) {
  return {
    label: "People",
    items: [
      { label: "Users", href: "/dashboard/users" },
      { label: "Managers", href: "/dashboard/managers" },
      { label: "Employees", href: "/dashboard/employees" },
      ...(features.teamLevels ? [TEAM_STRUCTURE] : []),
    ],
  };
}

function managerTeam(features) {
  if (!features.teamLevels) return { label: "Team", href: "/dashboard/employees" };
  return {
    label: "Team",
    items: [{ label: "Employees", href: "/dashboard/employees" }, TEAM_STRUCTURE],
  };
}

// Attendance and Leaves, each only when the company has its module (and the person may see
// attendance).
function attendance(has, sees) {
  const items = [
    ...(has("ATTENDANCE") && sees("ATTENDANCE")
      ? [{ label: "Attendance", href: "/dashboard/attendance" }] : []),
    ...(has("LEAVES") ? [{ label: "Leaves", href: "/dashboard/leaves" }] : []),
  ];
  return items.length > 0 ? [{ label: "Attendance", items }] : [];
}

// WorKiya's own pages: every company, what each can use, the plans and the audit log.
const COMPANIES = {
  label: "Companies",
  items: [
    { label: "Companies", href: "/dashboard/companies" },
    { label: "Permissions", href: "/dashboard/permissions" },
    { label: "Plans", href: "/dashboard/plans" },
    { label: "Audit log", href: "/dashboard/audit-log" },
    { label: "System", href: "/dashboard/system" },
  ],
};

// Monthly plans (tour programs): the person's own plan (they may add to it) and the team's
// plans (they may approve), each only when the company has the module.
function tourLinks(t, has, allowed) {
  const on = has("TOUR_PROGRAMS");
  return {
    myPlan: on && allowed("TOUR_PROGRAMS", "ADD")
      ? [{ label: t("tourProgram.singular"), href: "/dashboard/tour-program" }] : [],
    teamPlans: on && allowed("TOUR_PROGRAMS", "APPROVE")
      ? [{ label: t("tourProgram.plural"), href: "/dashboard/tour-programs" }] : [],
  };
}

// modules: keys of the modules the company can use (see useCompanySetup); null shows every
// module (the SUPER_ADMIN, who works on any company). can(module, action): the person's Role
// access (see useCan); left out, the role's default access.
export function buildNav(t, roleCode, features = {}, modules = null, can = null) {
  const allowed = can || ((key, action) => canWith(roleCode, null, key, action));
  const has = (key) => modules === null || modules.includes(key);
  const sees = (key) => allowed(key, "VIEW");
  const dashboard = { label: "Dashboard", href: "/dashboard" };
  const accounts = { label: t("account.plural"), href: "/dashboard/accounts" };
  const activities = { label: t("activity.plural"), href: "/dashboard/activities" };
  const reports = has("REPORTS") && sees("REPORTS")
    ? [{ label: "Reports", href: "/dashboard/reports" }] : [];
  const territory = features.territory && has("TERRITORY") && sees("TERRITORY")
    ? [{ label: "Territory", href: "/dashboard/territory" }] : [];
  // A Manager reads territory in forms; the page is in their menu only when they may change it.
  const managesTerritory = allowed("TERRITORY", "ADD") || allowed("TERRITORY", "EDIT");
  const clients = sees("CLIENTS") ? [accounts] : [];
  // Client changes: for people who decide requests to add, change or remove clients.
  const changes = allowed("CLIENT_CHANGES", "APPROVE")
    ? [{ label: `${t("account.singular")} changes`, href: "/dashboard/client-changes" }] : [];
  const visits = sees("VISITS") ? [activities] : [];
  // Daily reports: an employee sees their own; managers and admins also see their team today.
  const days = has("DAILY_REPORTS") && sees("DAILY_REPORTS");
  const dailyReports = days
    ? [{ label: t("dailyReport.plural"), href: "/dashboard/daily-reports" }] : [];
  const teamDays = days
    ? [{ label: "Team today", href: "/dashboard/team-today" }, ...dailyReports] : [];
  const { myPlan, teamPlans } = tourLinks(t, has, allowed);
  const time = attendance(has, sees);

  switch (roleCode) {
    case "SUPER_ADMIN":
      // The WorKiya admin works on any company, so the company pages are always there.
      return [dashboard, COMPANIES, people({ teamLevels: true }), accounts, ...changes,
        { label: "Territory", href: "/dashboard/territory" }, activities, ...teamDays,
        ...teamPlans, ...time, ...reports];
    case "ADMIN":
      return [dashboard, people(features), accounts, ...changes, ...territory, activities,
        ...teamDays, ...teamPlans, ...time, ...reports];
    case "MANAGER":
      return [dashboard, ...(sees("PEOPLE") ? [managerTeam(features)] : []), ...clients,
        ...(clients.length ? changes : []),
        ...(managesTerritory ? territory : []), ...visits, ...teamDays,
        // A Manager who reviews reaches their own plan from the team page.
        ...(teamPlans.length ? teamPlans : myPlan), ...time, ...reports];
    case "EMPLOYEE":
      return [dashboard, ...clients, ...visits, ...dailyReports, ...myPlan, ...time];
    default:
      // The user is still loading: show nothing that a role might not be allowed.
      return [dashboard];
  }
}

export function isActive(pathname, href) {
  if (pathname === href) return true;
  return href !== "/dashboard" && pathname.startsWith(`${href}/`);
}

export function isGroupActive(pathname, group) {
  return group.items.some((item) => isActive(pathname, item.href));
}
