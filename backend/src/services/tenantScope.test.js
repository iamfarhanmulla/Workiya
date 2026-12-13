const { ROLES } = require("../constants/roles");
const {
  toId, isSuperAdmin, resolveCompanyId, companyFilter, manageableUserFilter, roleFilter,
  teamManagerId, ownUserId, teamFilter,
} = require("./tenantScope");

const SUPER = { id: 1, companyId: null, roleCode: ROLES.SUPER_ADMIN };
const ADMIN = { id: 2, companyId: 7, roleCode: ROLES.ADMIN };

describe("tenantScope", () => {
  it.each([
    [undefined, null],
    [null, null],
    ["", null],
    ["7", 7],
  ])("toId(%p) is %p", (input, expected) => {
    // Arrange / Act
    const result = toId(input);

    // Assert
    expect(result).toBe(expected);
  });

  it("recognises only SUPER_ADMIN as cross-company", () => {
    // Arrange / Act
    const results = [isSuperAdmin(SUPER), isSuperAdmin(ADMIN), isSuperAdmin(undefined)];

    // Assert
    expect(results).toEqual([true, false, false]);
  });

  it.each([
    [SUPER, "5", { allowed: true, companyId: 5 }],
    [SUPER, "", { allowed: true, companyId: null }],
    [ADMIN, "", { allowed: true, companyId: 7 }],
    [ADMIN, 7, { allowed: true, companyId: 7 }],
    [ADMIN, "8", { allowed: false, companyId: null }],
  ])("resolveCompanyId(%o, %p)", (user, requested, expected) => {
    // Arrange / Act
    const result = resolveCompanyId(user, requested);

    // Assert
    expect(result).toEqual(expected);
  });

  it("does not filter a SUPER_ADMIN", () => {
    // Arrange
    const params = {};

    // Act
    const predicates = [
      companyFilter(SUPER, "c.company_id", params),
      manageableUserFilter(SUPER, params),
    ];

    // Assert
    expect(predicates).toEqual(["TRUE", "TRUE"]);
    expect(params).toEqual({});
  });

  it("limits other callers to their own company", () => {
    // Arrange
    const params = { search: "x" };

    // Act
    const predicate = companyFilter(ADMIN, "d.company_id", params);

    // Assert
    expect(predicate).toBe("d.company_id = @scopeCompanyId");
    expect(params).toEqual({ search: "x", scopeCompanyId: 7 });
  });

  it("binds NULL for a caller without a company, which matches no row", () => {
    // Arrange
    const params = {};

    // Act
    companyFilter({ roleCode: ROLES.ADMIN, companyId: null }, "company_id", params);

    // Assert
    expect(params.scopeCompanyId).toBeNull();
  });

  it("keeps SUPER_ADMIN accounts out of reach of other callers", () => {
    // Arrange
    const params = {};

    // Act
    const predicate = manageableUserFilter(ADMIN, params, "u.");

    // Assert
    expect(predicate).toBe(
      "u.company_id = @scopeCompanyId"
        + " AND u.role_id NOT IN (SELECT id FROM roles WHERE code = @superAdminCode)",
    );
    expect(params).toEqual({ scopeCompanyId: 7, superAdminCode: ROLES.SUPER_ADMIN });
  });

  it("filters by role code with and without a column prefix", () => {
    // Arrange
    const params = {};

    // Act
    const unprefixed = roleFilter(ROLES.EMPLOYEE, params);
    const prefixed = roleFilter(ROLES.EMPLOYEE, params, "u.");

    // Assert
    expect(unprefixed).toBe("role_id IN (SELECT id FROM roles WHERE code = @roleCode)");
    expect(prefixed).toBe("u.role_id IN (SELECT id FROM roles WHERE code = @roleCode)");
    expect(params).toEqual({ roleCode: ROLES.EMPLOYEE });
  });
});

describe("tenantScope team and own limits", () => {
  const MANAGER = { id: 20, companyId: 2, roleCode: ROLES.MANAGER };
  const EMPLOYEE = { id: 30, companyId: 2, roleCode: ROLES.EMPLOYEE };
  const custom = (user, moduleKey, scope) => ({
    ...user, access: { [moduleKey]: { actions: ["VIEW"], scope } },
  });

  it("limits a manager to their team and an employee to their own by default", () => {
    // Act / Assert
    expect(teamManagerId(MANAGER, "CLIENTS")).toBe(20);
    expect(ownUserId(MANAGER, "CLIENTS")).toBeNull();
    expect(ownUserId(EMPLOYEE, "VISITS")).toBe(30);
    expect(teamManagerId(EMPLOYEE, "VISITS")).toBeNull();
    expect(teamManagerId(ADMIN, "CLIENTS")).toBeNull();
    expect(ownUserId(SUPER, "CLIENTS")).toBeNull();
    expect(teamManagerId(null, "CLIENTS")).toBeNull();
    expect(ownUserId(null, "CLIENTS")).toBeNull();
  });

  it("follows the company's Role access", () => {
    // Act / Assert
    expect(teamManagerId(custom(MANAGER, "CLIENTS", "COMPANY"), "CLIENTS")).toBeNull();
    expect(ownUserId(custom(MANAGER, "CLIENTS", "OWN"), "CLIENTS")).toBe(20);
    expect(ownUserId(custom(EMPLOYEE, "VISITS", "COMPANY"), "VISITS")).toBeNull();
  });

  it("filters a column to the team only when the access is TEAM", () => {
    // Arrange
    const params = {};

    // Act
    const team = teamFilter(MANAGER, "PEOPLE", "u.id", params);
    const all = teamFilter(custom(MANAGER, "PEOPLE", "COMPANY"), "PEOPLE", "u.id", {});

    // Assert
    expect(team).toContain("user_team(@teamCompanyId::int, @teamManagerId::int)");
    expect(params).toEqual({ teamManagerId: 20, teamCompanyId: 2 });
    expect(all).toBe("TRUE");
  });
});
