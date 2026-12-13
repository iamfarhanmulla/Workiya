const { requirePermission } = require("./requirePermission");

function run(user) {
  const res = { status: jest.fn(() => res), json: jest.fn(() => res) };
  const next = jest.fn();
  requirePermission("CLIENTS", "ADD")({ user }, res, next);
  return { res, next };
}

describe("requirePermission", () => {
  it("lets through someone who may take the action", () => {
    // Act
    const { next } = run({ roleCode: "MANAGER", companyId: 2 });

    // Assert
    expect(next).toHaveBeenCalledWith();
  });

  it("refuses with 403 someone who may not", () => {
    // Act
    const { res, next } = run({ roleCode: "EMPLOYEE", companyId: 2 });

    // Assert
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ errorCode: "FORBIDDEN" }));
  });

  it("follows the company's Role access", () => {
    // Act
    const { next } = run({
      roleCode: "EMPLOYEE", companyId: 2, access: { CLIENTS: { actions: ["ADD"], scope: "OWN" } },
    });

    // Assert
    expect(next).toHaveBeenCalled();
  });

  it("carries the permission for the API docs and rejects unknown ones at start-up", () => {
    // Act / Assert
    expect(requirePermission("VISITS", "APPROVE").permission).toBe("VISITS.APPROVE");
    expect(() => requirePermission("REPORTS", "DELETE")).toThrow("Unknown permission");
    expect(() => requirePermission("NOPE", "VIEW")).toThrow("Unknown permission");
  });
});
