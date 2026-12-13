const {
  can, scopeOf, mergeAccess, allowedScope,
} = require("./access");
const { PERMISSION_MODULES } = require("../constants/permissions");

const MANAGER = { id: 20, companyId: 2, roleCode: "MANAGER" };
const EMPLOYEE = { id: 30, companyId: 2, roleCode: "EMPLOYEE" };
const moduleOf = (key) => PERMISSION_MODULES.find((m) => m.key === key);

describe("access defaults (the rules before Role access)", () => {
  it.each([
    ["CLIENTS", "VIEW", true, true],
    ["CLIENTS", "ADD", true, false],
    ["CLIENTS", "DELETE", true, false],
    ["VISITS", "APPROVE", true, false],
    ["VISIT_PLANS", "ADD", true, false],
    ["REPORTS", "VIEW", true, true],
    ["PEOPLE", "VIEW", true, false],
    ["PEOPLE", "DELETE", false, false],
    ["TERRITORY", "VIEW", true, true],
    ["TERRITORY", "EDIT", false, false],
  ])("%s %s: manager %s, employee %s", (moduleKey, action, manager, employee) => {
    // Act / Assert
    expect(can(MANAGER, moduleKey, action)).toBe(manager);
    expect(can(EMPLOYEE, moduleKey, action)).toBe(employee);
  });

  it("gives a manager team data and an employee their own", () => {
    // Act / Assert
    expect(scopeOf(MANAGER, "CLIENTS")).toBe("TEAM");
    expect(scopeOf(EMPLOYEE, "VISITS")).toBe("OWN");
    expect(scopeOf(EMPLOYEE, "TERRITORY")).toBe("COMPANY");
  });

  it("never limits the Super Admin or the Company Admin", () => {
    // Arrange
    const admin = {
      id: 10, companyId: 2, roleCode: "ADMIN", access: {},
    };

    // Act / Assert
    expect(can(admin, "PEOPLE", "DELETE")).toBe(true);
    expect(can({ roleCode: "SUPER_ADMIN" }, "TERRITORY", "EDIT")).toBe(true);
    expect(scopeOf(admin, "CLIENTS")).toBe("COMPANY");
  });

  it("refuses nobody signed in, unknown modules and unknown roles", () => {
    // Act / Assert
    expect(can(null, "CLIENTS", "VIEW")).toBe(false);
    expect(can(MANAGER, "NOPE", "VIEW")).toBe(false);
    expect(can({ roleCode: "GUEST" }, "CLIENTS", "VIEW")).toBe(false);
    expect(scopeOf(null, "CLIENTS")).toBe("COMPANY");
  });
});

describe("access.mergeAccess", () => {
  it("replaces only the modules a company changed", () => {
    // Act
    const access = mergeAccess("EMPLOYEE", [
      { moduleKey: "CLIENTS", actions: ["VIEW", "ADD"], scope: "COMPANY" },
    ]);
    const user = { ...EMPLOYEE, access };

    // Assert
    expect(can(user, "CLIENTS", "ADD")).toBe(true);
    expect(scopeOf(user, "CLIENTS")).toBe("COMPANY");
    expect(scopeOf(user, "VISITS")).toBe("OWN");
  });

  it("keeps the safety limits whatever is stored", () => {
    // Act
    const access = mergeAccess("EMPLOYEE", [
      { moduleKey: "PEOPLE", actions: ["VIEW", "ADD"], scope: "COMPANY" },
      { moduleKey: "REPORTS", actions: ["VIEW", "DELETE", "BOGUS"], scope: "TEAM" },
      { moduleKey: "TERRITORY", actions: ["VIEW", "EDIT"], scope: "OWN" },
    ]);
    const user = { ...EMPLOYEE, access };

    // Assert
    expect(can(user, "PEOPLE", "ADD")).toBe(false);
    expect(access.REPORTS.actions).toEqual(["VIEW"]);
    expect(scopeOf(user, "REPORTS")).toBe("OWN");
    expect(can(user, "TERRITORY", "EDIT")).toBe(true);
    expect(scopeOf(user, "TERRITORY")).toBe("COMPANY");
  });

  it("has nothing for a role that cannot be changed, and copes with no rows", () => {
    // Act / Assert
    expect(mergeAccess("ADMIN", [])).toBeNull();
    expect(mergeAccess("MANAGER", undefined).CLIENTS.scope).toBe("TEAM");
    expect(mergeAccess("MANAGER", null).PEOPLE.actions).toEqual(["VIEW", "ADD", "EDIT"]);
  });

  it("falls back to the role's first choice for a scope it may not have", () => {
    // Act / Assert
    expect(allowedScope(moduleOf("PEOPLE"), "MANAGER", "OWN")).toBe("TEAM");
    expect(allowedScope(moduleOf("PEOPLE"), "EMPLOYEE", "TEAM")).toBe("OWN");
    expect(allowedScope(moduleOf("TERRITORY"), "EMPLOYEE", "OWN")).toBe("COMPANY");
  });
});
