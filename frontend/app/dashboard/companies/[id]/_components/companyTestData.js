// What the company page tests answer GET calls with: the overview, modules, people,
// audit log and plans of company 7.

export const ok = (data) => Promise.resolve({ data: { success: true, data } });

export const PAGE = {
  company: {
    Id: 7,
    Name: "Medilife Pharma",
    Key: "medilife",
    City: "Pune",
    Industry: "PHARMA",
    Plan: "STARTUP",
    PlanName: "Startup",
    IsActive: true,
    AdminState: "ACTIVE",
    Health: "INVITED",
    TotalUsers: 2,
    Modules: ["TERRITORY"],
    ContactEmail: "hello@medilife.test",
    CreatedAtUtc: "2026-11-01T10:00:00Z",
  },
  stats: {
    people: 48, clients: 120, visitsThisMonth: 310, lastSignInAt: null,
  },
  roles: { admins: 1, managers: 4, employees: 43 },
  seats: { used: 48, limit: 50, left: 2 },
  checklist: [
    { key: "ADMIN_JOINED", done: false },
    { key: "INDUSTRY_SET", done: true },
    { key: "PEOPLE_ADDED", done: true },
    { key: "CLIENTS_ADDED", done: true },
    { key: "FIRST_VISIT", done: true },
  ],
};
export const MODULES = {
  plan: {
    code: "STARTUP", name: "Startup", pricePerUser: 149, userLimit: 50, modules: [],
  },
  modules: [
    {
      key: "PEOPLE", name: "People", core: true, enabled: true, inPlan: true, group: "PEOPLE",
    },
    {
      key: "TERRITORY",
      name: "Territory",
      description: "Areas, beats and routes",
      core: false,
      enabled: true,
      inPlan: false,
      group: "FIELD",
    },
    {
      key: "LEAVES", name: "Leaves", core: false, enabled: false, inPlan: false, group: "PEOPLE",
    },
  ],
};
const USERS_LIST = [
  {
    Id: 1,
    CompanyId: 7,
    FirstName: "Meera",
    LastName: "Rao",
    Email: "meera@medilife.test",
    RoleName: "Admin",
    IsActive: true,
  },
  {
    Id: 2,
    CompanyId: 8,
    FirstName: "Other",
    LastName: "Person",
    Email: "o@x.test",
    RoleName: "Employee",
    IsActive: true,
  },
];
const AUDIT = {
  items: [{
    id: 4,
    performedAt: new Date().toISOString(),
    eventType: "COMPANY_PLAN_CHANGED",
    entityType: "CompanyModules",
    company: { id: 7, name: "Medilife Pharma" },
    actor: { name: "Farhan M.", role: "SUPER_ADMIN" },
    oldValue: { plan: "STARTUP" },
    newValue: { plan: "PROFESSIONAL" },
  }],
  total: 1,
  pageSize: 15,
};

export function answer(url) {
  if (url === "/companies/7/overview") return ok(PAGE);
  if (url === "/companies/7/modules") return ok(MODULES);
  if (url === "/users") return ok(USERS_LIST);
  if (url === "/audit-logs") return ok(AUDIT);
  if (url === "/plans") return ok([{ code: "STARTUP", name: "Startup", isActive: true }]);
  return ok([]);
}
