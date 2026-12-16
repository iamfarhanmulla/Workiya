// Companies page rules ("_components" is private: no route). Rows come from the API in
// PascalCase (Id, Name, Plan…); the form and request body use camelCase.

export const PLANS = ["STARTUP", "PROFESSIONAL", "ENTERPRISE"];

export const PLAN_LABELS = {
  STARTUP: "Startup",
  PROFESSIONAL: "Professional",
  ENTERPRISE: "Enterprise",
};

export const PLAN_OPTIONS = PLANS.map((p) => ({ value: p, label: PLAN_LABELS[p] }));

// Ready-made setups (backend industryTemplates). Chosen once, when the company is created;
// the SUPER_ADMIN can change it later in Settings → Industry & features.
export const INDUSTRY_OPTIONS = [
  { value: "", label: "Choose later" },
  { value: "PHARMA", label: "Pharma" },
  { value: "FMCG", label: "FMCG / Distribution" },
  { value: "FIELD_SERVICE", label: "Field service" },
  { value: "FINANCE", label: "Insurance / Finance" },
  { value: "GENERAL", label: "Other / General" },
];

export const STATUS_FILTER_OPTIONS = [
  { value: "Active", label: "Active" },
  { value: "Inactive", label: "Inactive" },
];

// The company admin, asked for only when creating: every company has one. They get an
// invite email to set their own password.
export const EMPTY_ADMIN = Object.freeze({
  adminFirstName: "", adminLastName: "", adminEmail: "", adminPhone: "",
});

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const EMPTY_FORM = {
  name: "",
  key: "",
  contactEmail: "",
  contactPhone: "",
  address: "",
  city: "",
  country: "",
  plan: "STARTUP",
  industry: "",
  isActive: 1,
  ...EMPTY_ADMIN,
};

// view: the tab above the list (all / active / attention / inactive).
export const ALL_FILTERS = {
  search: "", plan: "All", industry: "All", module: "All", view: "all",
};

const VIEWS = Object.freeze({
  all: () => true,
  active: (c) => Boolean(c.IsActive),
  attention: (c) => (c.Attention || []).length > 0,
  inactive: (c) => !c.IsActive,
});

export const COMPANY_VIEWS = Object.freeze([
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "attention", label: "Needs attention" },
  { value: "inactive", label: "Inactive" },
]);

// How many companies each view tab shows.
export function viewCounts(companies) {
  return Object.fromEntries(Object.entries(VIEWS)
    .map(([key, test]) => [key, companies.filter(test).length]));
}

export function toForm(company) {
  return {
    name: company.Name || "",
    key: company.Key || "",
    contactEmail: company.ContactEmail || "",
    contactPhone: company.ContactPhone || "",
    address: company.Address || "",
    city: company.City || "",
    country: company.Country || "",
    plan: company.Plan || "STARTUP",
    industry: "",
    isActive: company.IsActive ? 1 : 0,
    ...EMPTY_ADMIN,
  };
}

// POST / PUT body. Creating also sends the company admin, and the industry when chosen.
export function toBody(form, isEdit) {
  const {
    industry, adminFirstName, adminLastName, adminEmail, adminPhone, ...rest
  } = form;
  if (isEdit) return rest;
  const admin = {
    firstName: adminFirstName.trim(),
    lastName: adminLastName.trim(),
    email: adminEmail.trim(),
    phoneNumber: adminPhone.trim(),
  };
  return industry ? { ...rest, industry, admin } : { ...rest, admin };
}

// The first reason the form cannot be saved, or "".
export function formProblem(form, isEdit = false) {
  if (!form.name) return "Company name is required.";
  if (isEdit) return "";
  if (!form.adminFirstName.trim()) return "Enter the company admin's first name.";
  if (!EMAIL_PATTERN.test(form.adminEmail.trim())) return "Enter the company admin's email.";
  return "";
}

// PATCH /companies/:id/status body: flips the current state.
export function statusBody(company) {
  return { isActive: company.IsActive ? 0 : 1 };
}

// "Pune, India", "Pune", "India" or "".
export function companyLocation(company) {
  return [company.City, company.Country].filter(Boolean).join(", ");
}

export function planLabel(plan) {
  return PLAN_LABELS[plan] || plan || "";
}

// Older rows may lack TotalUsers; fall back to managers + employees.
export function userCount(company) {
  if (company.TotalUsers != null) return company.TotalUsers;
  return (company.EmployeeCount || 0) + (company.ManagerCount || 0);
}

export function filterCompanies(companies, filters) {
  const term = filters.search.toLowerCase();
  const inView = VIEWS[filters.view] || VIEWS.all;
  return companies.filter((c) => {
    const text = `${c.Name || ""} ${c.City || ""} ${c.Country || ""}`.toLowerCase();
    return text.includes(term)
      && inView(c)
      && (filters.plan === "All" || c.Plan === filters.plan)
      && (filters.industry === "All" || c.Industry === filters.industry)
      && (filters.module === "All" || (c.Modules || []).includes(filters.module));
  });
}

export function companyCounts(companies) {
  const sum = (key) => companies.reduce((s, c) => s + (c[key] || 0), 0);
  const plan = (p) => companies.filter((c) => c.Plan === p).length;
  return {
    total: companies.length,
    active: companies.filter((c) => c.IsActive).length,
    inactive: companies.filter((c) => !c.IsActive).length,
    startup: plan("STARTUP"),
    professional: plan("PROFESSIONAL"),
    enterprise: plan("ENTERPRISE"),
    users: companies.reduce((s, c) => s + userCount(c), 0),
    employees: sum("EmployeeCount"),
    managers: sum("ManagerCount"),
  };
}
