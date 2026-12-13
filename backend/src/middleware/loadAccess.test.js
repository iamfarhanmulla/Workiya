const permissionRepository = require("../repositories/permission.repository");
const { loadAccess } = require("./loadAccess");

async function run(user) {
  const req = { user };
  const next = jest.fn();
  await loadAccess(req, {}, next);
  return { req, next };
}

describe("loadAccess", () => {
  beforeEach(() => {
    permissionRepository.listForRole.mockResolvedValue([
      { moduleKey: "CLIENTS", actions: ["VIEW", "ADD"], scope: "COMPANY" },
    ]);
  });

  it("puts a Manager's or Employee's access in their company on the request", async () => {
    // Act
    const { req, next } = await run({ id: 30, companyId: 2, roleCode: "EMPLOYEE" });

    // Assert
    expect(permissionRepository.listForRole).toHaveBeenCalledWith(2, "EMPLOYEE");
    expect(req.user.access.CLIENTS).toEqual({ actions: ["VIEW", "ADD"], scope: "COMPANY" });
    expect(req.user.access.VISITS.scope).toBe("OWN");
    expect(next).toHaveBeenCalledWith();
  });

  it.each([
    [{ id: 1, companyId: null, roleCode: "SUPER_ADMIN" }],
    [{ id: 10, companyId: 2, roleCode: "ADMIN" }],
    [undefined],
  ])("reads nothing for %p", async (user) => {
    // Act
    const { req, next } = await run(user);

    // Assert
    expect(permissionRepository.listForRole).not.toHaveBeenCalled();
    expect(req.user?.access).toBeUndefined();
    expect(next).toHaveBeenCalled();
  });
});
