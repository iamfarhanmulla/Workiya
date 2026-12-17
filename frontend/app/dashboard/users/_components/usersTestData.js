// Rows the Users page tests answer GET /users, /users/roles, /users/companies and
// /team/reports-to with. The tests mock @/lib/apiClient, so mockGets sets up that mock.
import { api } from "@/lib/apiClient";

export const ok = (data) => Promise.resolve({ data: { success: true, data } });

export const USERS = [
  {
    Id: 1,
    FirstName: "Asha",
    LastName: "Rao",
    Email: "asha@x.in",
    RoleId: 2,
    RoleName: "Manager",
    CompanyId: 5,
    CompanyName: "Sunrise Pharma",
    IsActive: true,
  },
  {
    Id: 2,
    FirstName: "Ravi",
    LastName: "Kumar",
    Email: "ravi@x.in",
    RoleId: 3,
    RoleName: "Employee",
    CompanyId: 5,
    ManagerId: 1,
    ManagerName: "Asha Rao",
    IsActive: false,
  },
  {
    Id: 3,
    FirstName: "Meera",
    Email: "meera@x.in",
    RoleId: 4,
    RoleName: "Company Admin",
    CompanyId: 5,
    IsActive: false,
    InviteStatus: "Invited",
    InviteExpiresAt: "2099-01-01T00:00:00Z",
  },
];
export const ROLES = [
  { Id: 1, Name: "Super Admin", Code: "SUPER_ADMIN" },
  { Id: 4, Name: "Company Admin", Code: "ADMIN" },
  { Id: 2, Name: "Manager", Code: "MANAGER" },
  { Id: 3, Name: "Employee", Code: "EMPLOYEE" },
];
export const COMPANIES = [
  { Id: 5, Name: "Sunrise Pharma", City: "Pune" },
  { Id: 6, Name: "Medilife" },
];
// GET /team/reports-to: managers for an employee; admins (then managers) for a manager.
export const REPORTS_TO = {
  EMPLOYEE: [{
    id: 1, name: "Asha Rao", roleCode: "MANAGER", designationName: "Area Manager",
  }],
  MANAGER: [{ id: 9, name: "Kiran Admin", roleCode: "ADMIN" }],
};

// Answers the page's GET calls; users and reportsTo replace the default answers.
export function mockGets({ users = ok(USERS), reportsTo = REPORTS_TO } = {}) {
  api.get.mockImplementation((path, config) => {
    if (path === "/users") return users;
    if (path === "/users/roles") return ok(ROLES);
    if (path === "/users/companies") return ok(COMPANIES);
    if (path === "/team/reports-to") return ok(reportsTo[config.params.role]);
    return Promise.reject(new Error(path));
  });
}
