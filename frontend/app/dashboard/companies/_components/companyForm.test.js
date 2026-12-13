import {
  ALL_FILTERS, EMPTY_FORM, companyCounts, companyLocation, filterCompanies, formProblem,
  planLabel, statusBody, toBody, toForm, userCount, viewCounts,
} from "./companyForm";

const COMPANIES = [
  {
    Id: 1,
    Name: "Sunrise Pharma",
    Key: "sunrise-pharma",
    City: "Pune",
    Country: "India",
    Plan: "ENTERPRISE",
    Industry: "PHARMA",
    Modules: ["REPORTS", "TERRITORY"],
    Attention: [],
    IsActive: true,
    TotalUsers: 12,
    EmployeeCount: 9,
    ManagerCount: 2,
  },
  {
    Id: 2,
    Name: "Blue Labs",
    City: "Berlin",
    Country: "Germany",
    Plan: "STARTUP",
    Industry: "FMCG",
    Modules: ["REPORTS"],
    Attention: [],
    IsActive: false,
    EmployeeCount: 3,
    ManagerCount: 1,
  },
  {
    Id: 3,
    Name: "Coastal Retail",
    Country: "India",
    Plan: "PROFESSIONAL",
    Attention: [{ type: "NO_ADMIN" }],
    IsActive: 1,
    TotalUsers: 0,
  },
];

const ADMIN = { adminFirstName: "Meera", adminEmail: "meera@medilife.test" };

describe("formProblem", () => {
  it.each([
    [{ ...EMPTY_FORM }, false, "Company name is required."],
    [{ ...EMPTY_FORM, name: "Acme" }, false, "Enter the company admin's first name."],
    [{ ...EMPTY_FORM, name: "Acme", adminFirstName: "Meera" }, false,
      "Enter the company admin's email."],
    [{
      ...EMPTY_FORM, name: "Acme", ...ADMIN, adminEmail: "meera@",
    }, false,
    "Enter the company admin's email."],
    [{ ...EMPTY_FORM, name: "Acme", ...ADMIN }, false, ""],
    [{ ...EMPTY_FORM, name: "Acme" }, true, ""],
  ])("needs a name, and a company admin when creating (%#)", (form, isEdit, expected) => {
    // Arrange / Act / Assert
    expect(formProblem(form, isEdit)).toBe(expected);
  });
});

describe("toBody", () => {
  it("sends the industry only when creating with one chosen", () => {
    // Arrange
    const form = { ...EMPTY_FORM, name: "Medilife" };

    // Act
    const created = toBody({ ...form, industry: "PHARMA" }, false);
    const later = toBody(form, false);
    const edited = toBody({ ...form, industry: "PHARMA" }, true);

    // Assert
    expect(created.industry).toBe("PHARMA");
    expect(later).not.toHaveProperty("industry");
    expect(edited).not.toHaveProperty("industry");
  });

  it("sends the company admin (trimmed) only when creating", () => {
    // Arrange
    const form = {
      ...EMPTY_FORM, name: "Medilife", ...ADMIN, adminLastName: " Rao ", adminPhone: "98",
    };

    // Act
    const created = toBody(form, false);
    const edited = toBody(form, true);

    // Assert
    expect(created.admin).toEqual({
      firstName: "Meera", lastName: "Rao", email: "meera@medilife.test", phoneNumber: "98",
    });
    expect(created).not.toHaveProperty("adminEmail");
    expect(edited).not.toHaveProperty("admin");
    expect(edited).not.toHaveProperty("adminFirstName");
  });
});

describe("toForm", () => {
  it("maps an API row to form values, defaulting the plan and blanks", () => {
    // Arrange / Act
    const form = toForm({ ...COMPANIES[1], Plan: null });

    // Assert
    expect(form).toEqual({
      ...EMPTY_FORM, name: "Blue Labs", city: "Berlin", country: "Germany", isActive: 0,
    });
  });
});

describe("statusBody", () => {
  it("flips the active flag", () => {
    // Arrange / Act / Assert
    expect(statusBody(COMPANIES[0])).toEqual({ isActive: 0 });
    expect(statusBody(COMPANIES[1])).toEqual({ isActive: 1 });
  });
});

describe("display helpers", () => {
  it("formats location, plan label and user count", () => {
    // Arrange / Act / Assert
    expect(companyLocation(COMPANIES[0])).toBe("Pune, India");
    expect(companyLocation(COMPANIES[2])).toBe("India");
    expect(planLabel("PROFESSIONAL")).toBe("Professional");
    expect(planLabel(null)).toBe("");
    expect(userCount(COMPANIES[0])).toBe(12);
    expect(userCount(COMPANIES[1])).toBe(4);
    expect(userCount(COMPANIES[2])).toBe(0);
  });
});

describe("filterCompanies", () => {
  it.each([
    [{ ...ALL_FILTERS, search: "BERLIN" }, [2]],
    [{ ...ALL_FILTERS, search: "india" }, [1, 3]],
    [{ ...ALL_FILTERS, plan: "STARTUP" }, [2]],
    [{ ...ALL_FILTERS, view: "active" }, [1, 3]],
    [{ ...ALL_FILTERS, view: "inactive" }, [2]],
    [{ ...ALL_FILTERS, view: "attention" }, [3]],
    [{ ...ALL_FILTERS, plan: "ENTERPRISE", view: "inactive" }, []],
    [{ ...ALL_FILTERS, industry: "FMCG" }, [2]],
    [{ ...ALL_FILTERS, module: "TERRITORY" }, [1]],
    [{ ...ALL_FILTERS, view: "unknown" }, [1, 2, 3]],
  ])("filters by search, chip, plan, industry and module (%#)", (filters, ids) => {
    // Arrange / Act
    const result = filterCompanies(COMPANIES, filters);

    // Assert
    expect(result.map((c) => c.Id)).toEqual(ids);
  });
});

describe("viewCounts", () => {
  it("counts the companies each chip shows", () => {
    // Act / Assert
    expect(viewCounts(COMPANIES)).toEqual({
      all: 3, active: 2, attention: 1, inactive: 1,
    });
  });
});

describe("companyCounts", () => {
  it("counts status, plans and users", () => {
    // Arrange / Act
    const counts = companyCounts(COMPANIES);

    // Assert
    expect(counts).toEqual({
      total: 3,
      active: 2,
      inactive: 1,
      startup: 1,
      professional: 1,
      enterprise: 1,
      users: 16,
      employees: 12,
      managers: 3,
    });
  });
});
