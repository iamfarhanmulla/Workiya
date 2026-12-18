// Groups for the Audit log screen's event filter. The first matching rule wins, so the more
// specific prefixes (ACTIVITY_TYPE_, USER_PASSWORD_RESET) come before the general ones.
const { AUDIT_EVENTS } = require("./auditEvents");

const AUDIT_CATEGORIES = Object.freeze([
  { key: "SECURITY", label: "Sign-in & security" },
  { key: "PEOPLE", label: "People" },
  { key: "PLATFORM", label: "Companies & plans" },
  { key: "CLIENTS", label: "Clients" },
  { key: "VISITS", label: "Visits & plans" },
  { key: "DAILY_REPORTS", label: "Daily reports & attendance" },
  { key: "TOUR_PROGRAMS", label: "Monthly plans" },
  { key: "SETTINGS", label: "Settings" },
]);

const RULES = Object.freeze([
  ["DAILY_REPORTS", /^DAY_/],
  ["TOUR_PROGRAMS", /^TOUR_/],
  ["SECURITY", /^(AUTH_|USER_PASSWORD_RESET$|USER_UNLOCKED$)/],
  ["SETTINGS", /^(TERMINOLOGY_|CUSTOM_FIELD_|ACTIVITY_TYPE_|DESIGNATION|BRANCH_|AREA_)/],
  ["PEOPLE", /^(USER_|INVITES_|TEAM_)/],
  ["PLATFORM", /^(COMPANY_|PLAN_|AUDIT_|PERMISSION|VIEW_AS_|ANNOUNCEMENT_)/],
  ["CLIENTS", /^(ACCOUNT|CLIENT_)/],
  ["VISITS", /^(ACTIVITY_|SUBMISSION_|VISIT_PLAN_|MISSED_|NIGHTLY_)/],
]);

function categoryOf(eventType) {
  const rule = RULES.find(([, pattern]) => pattern.test(eventType));
  return rule ? rule[0] : "SETTINGS";
}

// Every known event type of a category.
function eventsOf(category) {
  return Object.values(AUDIT_EVENTS).filter((event) => categoryOf(event) === category);
}

module.exports = { AUDIT_CATEGORIES, categoryOf, eventsOf };
