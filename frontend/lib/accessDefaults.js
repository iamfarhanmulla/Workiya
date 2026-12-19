// The default Role access of a Manager and an Employee: a copy of the backend's
// constants/permissions.js DEFAULT_ACCESS, used until the company's own access arrives with
// the company setup. Only for showing or hiding buttons; the API always decides.
const DEFAULT_ACTIONS = Object.freeze({
  MANAGER: Object.freeze({
    CLIENTS: ["VIEW", "ADD", "EDIT", "DELETE"],
    VISITS: ["VIEW", "ADD", "EDIT", "DELETE", "APPROVE"],
    VISIT_PLANS: ["ADD"],
    REPORTS: ["VIEW"],
    PEOPLE: ["VIEW", "ADD", "EDIT"],
    TERRITORY: ["VIEW"],
    DAILY_REPORTS: ["VIEW", "ADD", "EDIT", "APPROVE"],
    ATTENDANCE: ["VIEW"],
    TOUR_PROGRAMS: ["VIEW", "ADD", "EDIT", "APPROVE"],
    CLIENT_CHANGES: ["VIEW", "ADD", "APPROVE"],
  }),
  EMPLOYEE: Object.freeze({
    CLIENTS: ["VIEW"],
    VISITS: ["VIEW"],
    VISIT_PLANS: [],
    REPORTS: ["VIEW"],
    PEOPLE: [],
    TERRITORY: ["VIEW"],
    DAILY_REPORTS: ["VIEW", "ADD", "EDIT"],
    ATTENDANCE: ["VIEW"],
    TOUR_PROGRAMS: ["VIEW", "ADD", "EDIT"],
    CLIENT_CHANGES: ["VIEW", "ADD"],
  }),
});

const FULL_ROLES = new Set(["SUPER_ADMIN", "ADMIN"]);

// can(module, action) for a role and its access map (null: the defaults).
export function canWith(roleCode, access, moduleKey, action) {
  if (FULL_ROLES.has(roleCode)) return true;
  const actions = access ? access[moduleKey]?.actions : DEFAULT_ACTIONS[roleCode]?.[moduleKey];
  return Boolean(actions?.includes(action));
}

export default canWith;
