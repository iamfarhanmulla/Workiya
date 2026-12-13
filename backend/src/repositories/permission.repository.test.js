jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const { rows } = require("../../test/helpers/mockDb");

// test/setupMocks.js replaces this repository everywhere else; here the real one is tested.
const repository = jest.requireActual("./permission.repository");

beforeEach(() => db.reset());

describe("permission.repository", () => {
  it("reads one role's stored rows", async () => {
    // Arrange
    db.reset([rows({ moduleKey: "CLIENTS", actions: ["VIEW"], scope: "OWN" })]);

    // Act
    const result = await repository.listForRole(2, "EMPLOYEE");

    // Assert
    expect(result).toEqual([{ moduleKey: "CLIENTS", actions: ["VIEW"], scope: "OWN" }]);
    expect(db.calls[0].params).toEqual({ companyId: 2, roleCode: "EMPLOYEE" });
    expect(db.calls[0].text).toContain("NOT is_deleted");
  });

  it("reads every stored row of a company", async () => {
    // Act
    await repository.listForCompany(2);

    // Assert
    expect(db.calls[0].params).toEqual({ companyId: 2 });
  });

  it("saves rows as one upsert, actions as a comma list", async () => {
    // Act
    await repository.saveRows(2, "MANAGER", [
      { moduleKey: "CLIENTS", actions: ["VIEW", "ADD"], scope: "COMPANY" },
      { moduleKey: "PEOPLE", actions: [], scope: "TEAM" },
    ], 1);

    // Assert
    expect(db.calls[0].params).toEqual({
      companyId: 2,
      roleCode: "MANAGER",
      modules: ["CLIENTS", "PEOPLE"],
      actions: ["VIEW,ADD", ""],
      scopes: ["COMPANY", "TEAM"],
      userId: 1,
    });
    expect(db.calls[0].text).toContain("ON CONFLICT (company_id, role_code, module_key)");
  });

  it("saves nothing for no rows, and resets a role by soft delete", async () => {
    // Act
    await repository.saveRows(2, "MANAGER", [], 1);
    await repository.resetRole(2, "EMPLOYEE", 1);

    // Assert
    expect(db.calls).toHaveLength(1);
    expect(db.calls[0].text).toContain("SET is_deleted = true");
    expect(db.calls[0].params).toEqual({ companyId: 2, roleCode: "EMPLOYEE", userId: 1 });
  });
});
