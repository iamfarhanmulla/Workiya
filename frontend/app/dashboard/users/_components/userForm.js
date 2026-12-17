// Users page rules ("_components" is private: no route). Rows come from the API in
// PascalCase (Id, FirstName, RoleName…); the form and request body use camelCase.

export const EMPTY_FORM = {
  firstName: "",
  lastName: "",
  middleName: "",
  email: "",
  username: "",
  password: "",
  phoneNumber: "",
  displayName: "",
  roleId: "",
  companyId: "",
  managerId: "",
  isActive: 1,
};

export const ALL_FILTERS = {
  search: "", role: "All", company: "All", status: "All",
};

// One status per person, for the filter and the counts. INVITED / NOT_SENT / EXPIRED: still to
// set a password (the invite works, was never emailed, or lapsed). TEMP_PASSWORD: signed in
// with a password an admin gave out and must change it.
export function statusOf(user) {
  if (user.InviteStatus === "Invited") return "INVITED";
  if (user.InviteStatus === "NotSent") return "NOT_SENT";
  if (user.InviteStatus === "Expired") return "EXPIRED";
  if (!user.IsActive) return "INACTIVE";
  if (user.MustChangePassword) return "TEMP_PASSWORD";
  return "ACTIVE";
}

const WAITING = new Set(["INVITED", "NOT_SENT", "EXPIRED"]);

// The status tabs above the list. WAITING groups every invite still to be accepted (working,
// never emailed or lapsed); a single status (e.g. "EXPIRED") also works as a filter value.
export const USER_VIEWS = Object.freeze([
  { value: "All", label: "Everyone" },
  { value: "ACTIVE", label: "Active" },
  { value: "WAITING", label: "Invited" },
  { value: "TEMP_PASSWORD", label: "Temporary password" },
  { value: "INACTIVE", label: "Inactive" },
]);

const inView = (status, view) => view === "All" || status === view
  || (view === "WAITING" && WAITING.has(status));

// How many people each status tab shows.
export function userViewCounts(users) {
  const statuses = users.map(statusOf);
  return Object.fromEntries(USER_VIEWS.map((v) => [
    v.value, statuses.filter((s) => inView(s, v.value)).length,
  ]));
}

export function toForm(user) {
  return {
    firstName: user.FirstName || "",
    lastName: user.LastName || "",
    middleName: user.MiddleName || "",
    email: user.Email || "",
    username: user.Username || "",
    password: "",
    phoneNumber: user.PhoneNumber || "",
    displayName: user.DisplayName || "",
    roleId: user.RoleId || "",
    companyId: user.CompanyId || "",
    managerId: user.ManagerId || "",
    isActive: user.IsActive ? 1 : 0,
  };
}

// The first reason the form cannot be saved, or "". needsCompany: the person saving
// (a SUPER_ADMIN) must pick the company; a company admin always adds to their own.
export function formProblem(form, isEdit, needsCompany = false) {
  if (needsCompany && !form.companyId) return "Company is required.";
  if (!isEdit && !form.firstName.trim()) return "First name is required.";
  if (!form.email) return "Email is required.";
  if (!form.roleId) return "Role is required.";
  if (!isEdit && !form.password) return "Password is required.";
  return "";
}

// An empty password on edit means "keep the current one", so it is not sent.
export function toBody(form, isEdit) {
  const body = { ...form };
  if (isEdit && !body.password) delete body.password;
  return body;
}

export function filterUsers(users, filters) {
  const term = filters.search.toLowerCase();
  return users.filter((u) => {
    const text = `${u.FirstName || ""} ${u.LastName || ""} ${u.Email || ""} ${u.PhoneNumber || ""}`
      .toLowerCase();
    return text.includes(term)
      && (filters.role === "All" || u.RoleName === filters.role)
      && (filters.company === "All" || String(u.CompanyId) === filters.company)
      && inView(statusOf(u), filters.status);
  });
}

// One option per manager that at least one listed user reports to.
export function managerOptions(users) {
  const seen = new Map();
  users.forEach((u) => {
    if (u.ManagerId && !seen.has(u.ManagerId)) {
      seen.set(u.ManagerId, { value: String(u.ManagerId), label: u.ManagerName?.trim() || "" });
    }
  });
  return [...seen.values()];
}

export function userCounts(users) {
  const role = (code, name) => users.filter((u) => u.RoleCode === code || u.RoleName === name)
    .length;
  const statuses = users.map(statusOf);
  return {
    total: users.length,
    companies: new Set(users.map((u) => u.CompanyId).filter(Boolean)).size,
    active: users.filter((u) => u.IsActive).length,
    admins: role("ADMIN", "Admin"),
    managers: role("MANAGER", "Manager"),
    employees: role("EMPLOYEE", "Employee"),
    waiting: statuses.filter((s) => WAITING.has(s)).length,
    expired: statuses.filter((s) => s === "EXPIRED").length,
    tempPassword: statuses.filter((s) => s === "TEMP_PASSWORD").length,
  };
}

// Pill tone per role: a company admin stands out, managers in blue, the rest neutral.
const ROLE_TONES = Object.freeze({
  SUPER_ADMIN: "warn", ADMIN: "accent", MANAGER: "info", EMPLOYEE: "neutral",
});
const ROLE_CODES = Object.freeze({
  "Super Admin": "SUPER_ADMIN", "Company Admin": "ADMIN", Admin: "ADMIN", Manager: "MANAGER",
});

export function roleTone(user) {
  return ROLE_TONES[user.RoleCode || ROLE_CODES[user.RoleName]] || "neutral";
}
