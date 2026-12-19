// What a Manager and an Employee may do in each module, per company. The Company Admin always
// has every action on the whole company and the SUPER_ADMIN works on every company; neither is
// limited by this file. A company stores only the rows it changed (role_permissions); every
// other row uses DEFAULT_ACCESS, which is the app's behaviour before Role access existed.
const { ROLES } = require("./roles");

const ACTIONS = Object.freeze({
  VIEW: "VIEW", ADD: "ADD", EDIT: "EDIT", DELETE: "DELETE", APPROVE: "APPROVE",
});

// Whose data an action reaches: the person's own, their team (everyone below them in
// Reports to) or the whole company.
const SCOPES = Object.freeze({ OWN: "OWN", TEAM: "TEAM", COMPANY: "COMPANY" });

const {
  VIEW, ADD, EDIT, DELETE, APPROVE,
} = ACTIONS;
const { OWN, TEAM, COMPANY } = SCOPES;

// actions: what can be ticked. scopes: the "Whose data" choices per role (a role missing
// here cannot be given the module: an Employee never manages people or generates plans).
// null scopes: the module's data belongs to the whole company (territory).
const PERMISSION_MODULES = Object.freeze([
  {
    key: "CLIENTS",
    actions: [VIEW, ADD, EDIT, DELETE],
    scopes: { [ROLES.MANAGER]: [OWN, TEAM, COMPANY], [ROLES.EMPLOYEE]: [OWN, COMPANY] },
    note: "Edit includes assigning reps, transfers and switching a client on or off",
  },
  {
    key: "VISITS",
    actions: [VIEW, ADD, EDIT, DELETE, APPROVE],
    scopes: { [ROLES.MANAGER]: [OWN, TEAM, COMPANY], [ROLES.EMPLOYEE]: [OWN, COMPANY] },
    note: "Approve: review visit reports. Doing your own visits is always allowed",
  },
  {
    key: "VISIT_PLANS",
    actions: [ADD],
    scopes: { [ROLES.MANAGER]: [TEAM, COMPANY] },
    note: "Add: generate monthly visit plans",
  },
  {
    key: "REPORTS",
    actions: [VIEW],
    scopes: { [ROLES.MANAGER]: [OWN, TEAM, COMPANY], [ROLES.EMPLOYEE]: [OWN, COMPANY] },
    note: "Coverage and trends",
  },
  {
    key: "PEOPLE",
    actions: [VIEW, ADD, EDIT, DELETE],
    scopes: { [ROLES.MANAGER]: [TEAM, COMPANY] },
    note: "Employees only. Add: invite. Edit includes switching a person on or off",
  },
  {
    key: "TERRITORY",
    actions: [VIEW, ADD, EDIT, DELETE],
    scopes: null,
    note: "HQs and areas",
  },
  {
    key: "DAILY_REPORTS",
    actions: [VIEW, ADD, EDIT, APPROVE],
    scopes: { [ROLES.MANAGER]: [OWN, TEAM, COMPANY], [ROLES.EMPLOYEE]: [OWN] },
    note: "Add: start and send your own day. Approve: review daily reports",
  },
  {
    key: "ATTENDANCE",
    actions: [VIEW],
    scopes: { [ROLES.MANAGER]: [OWN, TEAM, COMPANY], [ROLES.EMPLOYEE]: [OWN] },
    note: "Worked out from daily reports",
  },
  {
    key: "TOUR_PROGRAMS",
    actions: [VIEW, ADD, EDIT, APPROVE],
    scopes: { [ROLES.MANAGER]: [OWN, TEAM, COMPANY], [ROLES.EMPLOYEE]: [OWN] },
    note: "Add/Edit: plan your own month. Approve: review plans",
  },
  {
    key: "CLIENT_CHANGES",
    // Not a product module of its own: shown by this name, on whenever Clients is on.
    name: "Client changes",
    module: "CLIENTS",
    actions: [VIEW, ADD, APPROVE],
    scopes: { [ROLES.MANAGER]: [OWN, TEAM, COMPANY], [ROLES.EMPLOYEE]: [OWN] },
    note: "Add: ask to add, change or remove a client. Approve: decide on requests",
  },
]);

const access = (actions, scope) => Object.freeze({ actions: Object.freeze(actions), scope });

const DEFAULT_ACCESS = Object.freeze({
  [ROLES.MANAGER]: Object.freeze({
    CLIENTS: access([VIEW, ADD, EDIT, DELETE], TEAM),
    VISITS: access([VIEW, ADD, EDIT, DELETE, APPROVE], TEAM),
    VISIT_PLANS: access([ADD], TEAM),
    REPORTS: access([VIEW], TEAM),
    PEOPLE: access([VIEW, ADD, EDIT], TEAM),
    TERRITORY: access([VIEW], COMPANY),
    DAILY_REPORTS: access([VIEW, ADD, EDIT, APPROVE], TEAM),
    ATTENDANCE: access([VIEW], TEAM),
    TOUR_PROGRAMS: access([VIEW, ADD, EDIT, APPROVE], TEAM),
    CLIENT_CHANGES: access([VIEW, ADD, APPROVE], TEAM),
  }),
  [ROLES.EMPLOYEE]: Object.freeze({
    CLIENTS: access([VIEW], OWN),
    VISITS: access([VIEW], OWN),
    VISIT_PLANS: access([], OWN),
    REPORTS: access([VIEW], OWN),
    PEOPLE: access([], OWN),
    TERRITORY: access([VIEW], COMPANY),
    DAILY_REPORTS: access([VIEW, ADD, EDIT], OWN),
    ATTENDANCE: access([VIEW], OWN),
    TOUR_PROGRAMS: access([VIEW, ADD, EDIT], OWN),
    CLIENT_CHANGES: access([VIEW, ADD], OWN),
  }),
});

// Roles whose access a company can change.
const CONFIGURABLE_ROLES = Object.freeze([ROLES.MANAGER, ROLES.EMPLOYEE]);

module.exports = {
  ACTIONS, SCOPES, PERMISSION_MODULES, DEFAULT_ACCESS, CONFIGURABLE_ROLES,
};
