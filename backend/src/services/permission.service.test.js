jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/auditLog.repository");
jest.mock("../repositories/company.repository");
jest.mock("./companyModule.service");
jest.mock("./audit.service");

const db = require("../config/db");
const permissionRepository = require("../repositories/permission.repository");
const auditLogRepository = require("../repositories/auditLog.repository");
const companies = require("../repositories/company.repository");
const companyModuleService = require("./companyModule.service");
const auditService = require("./audit.service");
const service = require("./permission.service");

const CTX = {
  companyId: 2, userId: 1, ip: "10.0.0.1", userAgent: "jest",
};
const row = (gridView, key) => gridView.modules.find((m) => m.key === key);

beforeEach(() => {
  jest.clearAllMocks();
  db.withTransaction.mockImplementation(async (work) => work({ query: db.query }));
  permissionRepository.listForCompany.mockResolvedValue([]);
  companyModuleService.enabledKeys.mockResolvedValue(["PEOPLE", "CLIENTS", "VISITS", "REPORTS"]);
});

describe("permission.getGrid", () => {
  it("shows the defaults, what can be ticked and which modules are switched on", async () => {
    // Act
    const view = await service.getGrid(2, "MANAGER");

    // Assert
    expect(row(view, "CLIENTS")).toMatchObject({
      name: "Clients",
      actions: ["VIEW", "ADD", "EDIT", "DELETE"],
      granted: ["VIEW", "ADD", "EDIT", "DELETE"],
      scope: "TEAM",
      scopeChoices: ["OWN", "TEAM", "COMPANY"],
      available: true,
      moduleEnabled: true,
      changed: false,
    });
    expect(row(view, "TERRITORY")).toMatchObject({ scope: null, moduleEnabled: false });
  });

  it("marks a company's change and what cannot be given to employees", async () => {
    // Arrange
    permissionRepository.listForCompany.mockResolvedValue([
      {
        roleCode: "EMPLOYEE", moduleKey: "CLIENTS", actions: ["VIEW", "ADD"], scope: "OWN",
      },
      {
        roleCode: "MANAGER", moduleKey: "REPORTS", actions: [], scope: "TEAM",
      },
    ]);

    // Act
    const view = await service.getGrid(2, "EMPLOYEE");

    // Assert
    expect(row(view, "CLIENTS")).toMatchObject({ granted: ["VIEW", "ADD"], changed: true });
    expect(row(view, "REPORTS")).toMatchObject({ granted: ["VIEW"], changed: false });
    expect(row(view, "PEOPLE")).toMatchObject({ available: false, granted: [] });
  });

  it("refuses roles whose access cannot change", async () => {
    // Act / Assert
    await expect(service.getGrid(2, "ADMIN")).rejects.toMatchObject({ status: 400 });
  });
});

describe("permission.saveGrid", () => {
  it("stores rows that differ from the defaults and clears the others", async () => {
    // Arrange
    permissionRepository.listForCompany
      .mockResolvedValueOnce([])
      .mockResolvedValue([{
        roleCode: "MANAGER", moduleKey: "REPORTS", actions: [], scope: "TEAM",
      }]);

    // Act
    await service.saveGrid(CTX, "MANAGER", [
      { key: "REPORTS", actions: [], scope: "TEAM" },
      { key: "CLIENTS", actions: ["VIEW", "ADD", "EDIT", "DELETE"], scope: "TEAM" },
    ]);

    // Assert
    expect(permissionRepository.resetModules)
      .toHaveBeenCalledWith(2, "MANAGER", ["CLIENTS"], 1, expect.anything());
    expect(permissionRepository.saveRows).toHaveBeenCalledWith(2, "MANAGER", [
      { moduleKey: "REPORTS", actions: [], scope: "TEAM" },
    ], 1, expect.anything());
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "PERMISSION_CHANGED",
      companyId: 2,
      oldValue: { role: "MANAGER", REPORTS: { actions: ["VIEW"], scope: "TEAM" } },
      newValue: { role: "MANAGER", REPORTS: { actions: [], scope: "TEAM" } },
    }));
  });

  it("writes no audit entry when nothing changed", async () => {
    // Act
    await service.saveGrid(CTX, "EMPLOYEE", [{ key: "CLIENTS", actions: ["VIEW"], scope: "OWN" }]);

    // Assert
    expect(auditService.log).not.toHaveBeenCalled();
  });

  it.each([
    [{ key: "NOPE", actions: [], scope: "OWN" }, "Unknown module NOPE."],
    [{ key: "PEOPLE", actions: ["VIEW"], scope: "TEAM" },
      "People & teams cannot be given to this role."],
    [{ key: "REPORTS", actions: ["DELETE"], scope: "OWN" }, "Reports has no DELETE action."],
    [{ key: "CLIENTS", actions: ["VIEW"], scope: "TEAM" },
      "Clients cannot reach team data for this role."],
  ])("refuses %p for an employee", async (change, message) => {
    // Act
    const error = await service.saveGrid(CTX, "EMPLOYEE", [change]).catch((e) => e);

    // Assert
    expect(error).toMatchObject({ status: 400, message });
    expect(permissionRepository.saveRows).not.toHaveBeenCalled();
  });

  it("stores territory with the whole company as its data", async () => {
    // Act
    await service.saveGrid(CTX, "MANAGER", [{ key: "TERRITORY", actions: ["VIEW", "EDIT"] }]);

    // Assert
    expect(permissionRepository.saveRows.mock.calls[0][2])
      .toEqual([{ moduleKey: "TERRITORY", actions: ["VIEW", "EDIT"], scope: "COMPANY" }]);
  });
});

describe("permission.resetRole and copyFrom", () => {
  it("resets a role and logs what went back", async () => {
    // Arrange
    permissionRepository.listForCompany.mockResolvedValueOnce([{
      roleCode: "EMPLOYEE", moduleKey: "CLIENTS", actions: ["VIEW", "ADD"], scope: "OWN",
    }]);

    // Act
    await service.resetRole(CTX, "EMPLOYEE");

    // Assert
    expect(permissionRepository.resetRole).toHaveBeenCalledWith(2, "EMPLOYEE", 1);
    expect(auditService.log.mock.calls[0][0]).toMatchObject({
      eventType: "PERMISSIONS_RESET",
      newValue: { role: "EMPLOYEE", CLIENTS: { actions: ["VIEW"], scope: "OWN" } },
    });
  });

  it("logs nothing when a role already has the defaults", async () => {
    // Act
    await service.resetRole(CTX, "MANAGER");

    // Assert
    expect(auditService.log).not.toHaveBeenCalled();
  });

  it("copies both roles from another company", async () => {
    // Arrange
    companies.exists.mockResolvedValue(true);
    permissionRepository.listForCompany.mockResolvedValue([{
      roleCode: "EMPLOYEE", moduleKey: "CLIENTS", actions: ["VIEW", "ADD"], scope: "OWN",
    }]);

    // Act
    await service.copyFrom(CTX, 5);

    // Assert
    expect(permissionRepository.listForCompany).toHaveBeenCalledWith(5);
    expect(permissionRepository.resetRole.mock.calls.map((c) => c[1]))
      .toEqual(["MANAGER", "EMPLOYEE"]);
    expect(permissionRepository.saveRows.mock.calls[1]).toEqual([2, "EMPLOYEE", [
      { moduleKey: "CLIENTS", actions: ["VIEW", "ADD"], scope: "OWN" },
    ], 1, expect.anything()]);
    expect(auditService.log.mock.calls[0][0]).toMatchObject({
      eventType: "PERMISSIONS_COPIED", newValue: { fromCompanyId: 5, rows: 1 },
    });
  });

  it("refuses copying from itself or from a company that does not exist", async () => {
    // Arrange
    companies.exists.mockResolvedValue(false);

    // Act / Assert
    await expect(service.copyFrom(CTX, 2)).rejects.toMatchObject({ status: 400 });
    await expect(service.copyFrom(CTX, 99)).rejects.toMatchObject({ status: 404 });
  });
});

describe("permission.history", () => {
  it("reads the company's Role access entries, 15 a page", async () => {
    // Arrange
    auditLogRepository.search.mockResolvedValue([{
      id: "8",
      performedAt: "2026-12-14T05:00:00Z",
      eventType: "PERMISSION_CHANGED",
      actorName: "Super Admin",
      actorRole: "SUPER_ADMIN",
      oldValue: { role: "MANAGER" },
      newValue: { role: "MANAGER" },
      total: 1,
    }]);

    // Act
    const page = await service.history(2, 2);

    // Assert
    expect(auditLogRepository.search).toHaveBeenCalledWith(
      {
        companyId: 2,
        eventTypes: ["PERMISSION_CHANGED", "PERMISSIONS_RESET", "PERMISSIONS_COPIED"],
      },
      { limit: 15, offset: 15 },
    );
    expect(page).toMatchObject({ total: 1, page: 2, pageSize: 15 });
    expect(page.items[0]).toMatchObject({
      id: 8, actor: { name: "Super Admin", role: "SUPER_ADMIN" },
    });
  });

  it("answers an empty first page", async () => {
    // Arrange
    auditLogRepository.search.mockResolvedValue([]);

    // Act / Assert
    expect(await service.history(2)).toEqual({
      items: [], total: 0, page: 1, pageSize: 15,
    });
  });
});
