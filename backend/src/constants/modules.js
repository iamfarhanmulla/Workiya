// What a company can use. The list lives in code because each module is code; plans
// (plan_modules) and each company's own choice (company_modules) only switch them on or off.
// core: always on, cannot be switched off. comingSoon: can be planned and switched on, but its
// pages are not built yet. feature: stored in the companies.feature_* column the app already
// reads, instead of company_modules (switching Territory on also hands out clients by area).
const MODULES = Object.freeze([
  {
    key: "PEOPLE",
    name: "People & teams",
    group: "CORE",
    core: true,
    description: "Users, roles, Reports to, invites",
  },
  {
    key: "CLIENTS",
    name: "Clients",
    group: "CORE",
    core: true,
    description: "Doctors, chemists, shops, customers",
  },
  {
    key: "VISITS",
    name: "Visits & activities",
    group: "CORE",
    core: true,
    description: "Plan, check in, report and review visits",
  },
  {
    key: "VISIT_PLANS",
    name: "Visit plans",
    group: "FIELD_WORK",
    description: "Monthly visit targets by client category",
  },
  {
    key: "TERRITORY",
    name: "Territory",
    group: "FIELD_WORK",
    feature: "territory",
    description: "HQs and areas, clients by area",
  },
  {
    key: "DAILY_REPORTS",
    name: "Daily reports",
    group: "FIELD_WORK",
    description: "End-of-day reports with manager review",
  },
  {
    key: "TOUR_PROGRAMS",
    name: "Monthly plans",
    group: "FIELD_WORK",
    description: "Each person plans their month, the manager approves",
  },
  {
    key: "ATTENDANCE",
    name: "Attendance",
    group: "HR",
    description: "Worked out from daily reports, monthly sheet",
  },
  {
    key: "LEAVES",
    name: "Leaves",
    group: "HR",
    comingSoon: true,
    description: "Apply, approve up the team tree",
  },
  {
    key: "EXPENSES",
    name: "Expenses",
    group: "HR",
    comingSoon: true,
    description: "Claims with bills and approval",
  },
  {
    key: "REPORTS",
    name: "Reports",
    group: "INSIGHTS",
    description: "Coverage, missed visits, trends",
  },
  {
    key: "TEAM_LEVELS",
    name: "Team levels",
    group: "INSIGHTS",
    feature: "teamLevels",
    description: "Managers above managers (RSM → ASM → TBM)",
  },
  {
    key: "EXCEL_IMPORT",
    name: "Excel import",
    group: "INSIGHTS",
    description: "Bulk add people and clients",
  },
]);

const MODULE_GROUPS = Object.freeze([
  { key: "CORE", label: "Core · always on" },
  { key: "FIELD_WORK", label: "Field work" },
  { key: "HR", label: "HR" },
  { key: "INSIGHTS", label: "Insights & tools" },
]);

const MODULE_KEYS = Object.freeze(Object.fromEntries(MODULES.map((m) => [m.key, m.key])));
const OPTIONAL_MODULES = Object.freeze(MODULES.filter((m) => !m.core));
const OPTIONAL_KEYS = Object.freeze(OPTIONAL_MODULES.map((m) => m.key));

module.exports = {
  MODULES, MODULE_GROUPS, MODULE_KEYS, OPTIONAL_MODULES, OPTIONAL_KEYS,
};
