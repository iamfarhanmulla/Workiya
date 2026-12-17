import { matchesStatus, peopleCounts } from "@/components/invites/inviteStatus";
import { EMPTY_PLACEMENT, placementOf } from "@/components/people/PlacementFields";
import { expiredInvites, inviteNote } from "@/app/dashboard/employees/_components/peopleList";

// Managers page rules ("_components" is private: no route). Rows come from the API in
// PascalCase (Id, FirstName, EmployeeCount…); the form and request body use camelCase.

export const EMPTY_FORM = {
  firstName: "",
  lastName: "",
  middleName: "",
  email: "",
  phoneNumber: "",
  displayName: "",
  companyId: "",
  managerId: "",
  password: "",
  isActive: 1,
  ...EMPTY_PLACEMENT,
};

export const ALL_FILTERS = { search: "", company: "All", status: "All" };

export function managerName(m) {
  return `${m.FirstName || ""} ${m.LastName || ""}`.trim() || m.DisplayName || m.Email || "—";
}

export function toForm(m) {
  return {
    firstName: m.FirstName || "",
    lastName: m.LastName || "",
    middleName: m.MiddleName || "",
    email: m.Email || "",
    phoneNumber: m.PhoneNumber || "",
    displayName: m.DisplayName || "",
    companyId: m.CompanyId || "",
    managerId: m.ManagerId || "",
    password: "",
    isActive: m.IsActive ? 1 : 0,
    ...placementOf(m),
  };
}

// The first reason the form cannot be saved, or "".
export function formProblem(form, isEdit) {
  if (!isEdit && !form.firstName.trim()) return "First name is required.";
  if (!form.email) return "Email is required.";
  if (!isEdit && !form.password) return "Password is required for new manager.";
  return "";
}

// An empty password on edit means "keep the current one", so it is not sent.
export function toBody(form, isEdit) {
  const body = { ...form };
  if (isEdit && !body.password) delete body.password;
  return body;
}

export function filterManagers(managers, filters) {
  const term = filters.search.toLowerCase();
  return managers.filter((m) => {
    const matches = managerName(m).toLowerCase().includes(term)
      || (m.Email || "").toLowerCase().includes(term);
    return matches && matchesStatus(m, filters.status)
      && (filters.company === "All" || String(m.CompanyId) === filters.company);
  });
}

// The summary strip above the list (StatStrip items). c: managerCounts(rows).
export function managerStrip(c, rows) {
  return [
    {
      icon: "supervisor_account", label: "Managers", value: c.total, note: `${c.active} active`,
    },
    {
      icon: "badge", tone: "gr", label: "Employees led", value: c.employees, note: "In their teams",
    },
    {
      icon: "mark_email_unread",
      tone: "gr",
      label: "Open invites",
      value: c.invited,
      note: inviteNote(rows),
      noteTone: expiredInvites(rows) > 0 ? "down" : undefined,
    },
    {
      icon: "person_off", tone: "gr", label: "Inactive", value: c.inactive, note: "Cannot sign in",
    },
  ];
}

export function managerCounts(managers) {
  return {
    ...peopleCounts(managers),
    employees: managers.reduce((sum, m) => sum + (m.EmployeeCount || 0), 0),
  };
}
