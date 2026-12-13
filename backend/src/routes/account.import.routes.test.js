const request = require("supertest");

jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../services/clientImport.service");
jest.mock("../services/account.service");
jest.mock("../services/companyModule.service");

const db = require("../config/db");
const app = require("../app");
const companyModuleService = require("../services/companyModule.service");
const clientImportService = require("../services/clientImport.service");
const accountService = require("../services/account.service");
const { XHR, USERS, authCookie } = require("../../test/helpers/apiHarness");

function send(method, url, user, body) {
  const req = request(app)[method](`/api/v1/accounts${url}`)
    .set("Cookie", authCookie(user)).set(XHR)
    .set("User-Agent", "jest-agent");
  return body === undefined ? req : req.send(body);
}

const AREAS = [{ name: "Ozar", branchName: "Nashik 1" }];
const ROWS = [{
  row: 2, name: "Dr. A", clientTypeId: 7, areaId: 6,
}];
const ADMIN_CTX = {
  companyId: 2, userId: USERS.admin.id, ip: expect.any(String), userAgent: "jest-agent",
};

beforeEach(() => {
  companyModuleService.isEnabled.mockResolvedValue(true);
  db.reset();
});

describe("account routes: client import", () => {
  it("creates the file's missing areas for an ADMIN", async () => {
    // Arrange
    clientImportService.createAreas.mockResolvedValue([{ ...AREAS[0], id: 6 }]);

    // Act
    const res = await send("post", "/import/areas", USERS.admin, { areas: AREAS });

    // Assert
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ data: [{ id: 6 }], message: "Areas ready." });
    expect(clientImportService.createAreas).toHaveBeenCalledWith(ADMIN_CTX, AREAS);
  });

  it("imports a batch without caching the answer", async () => {
    // Arrange
    clientImportService.importBatch.mockResolvedValue({ imported: 1, skipped: [] });

    // Act
    const res = await send("post", "/import", USERS.admin, { rows: ROWS });

    // Assert
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body).toMatchObject({ data: { imported: 1 }, message: "1 imported." });
    expect(clientImportService.importBatch).toHaveBeenCalledWith(ADMIN_CTX, ROWS);
  });

  it("imports into the company a SUPER_ADMIN names", async () => {
    // Arrange
    clientImportService.importBatch.mockResolvedValue({ imported: 0, skipped: [] });

    // Act
    await send("post", "/import", USERS.superAdmin, { companyId: 5, rows: ROWS });

    // Assert
    expect(clientImportService.importBatch.mock.calls[0][0]).toMatchObject({ companyId: 5 });
  });

  it.each([
    [USERS.superAdmin, {}, 400, "COMPANY_REQUIRED"],
    [USERS.admin, { companyId: 3 }, 403, "FORBIDDEN"],
  ])("checks the company before importing", async (user, extra, status, errorCode) => {
    // Arrange / Act
    const res = await send("post", "/import/areas", user, { ...extra, areas: AREAS });

    // Assert
    expect(res.status).toBe(status);
    expect(res.body.errorCode).toBe(errorCode);
    expect(clientImportService.createAreas).not.toHaveBeenCalled();
  });

  it.each([
    ["/import/areas", { areas: AREAS }],
    ["/import", { rows: ROWS }],
  ])("refuses a MANAGER on %s", async (url, body) => {
    // Arrange / Act
    const res = await send("post", url, USERS.manager, body);

    // Assert
    expect(res.status).toBe(403);
  });

  it.each([
    ["/import/areas", { areas: [] }],
    ["/import/areas", { areas: [{ name: "Ozar", branchName: " " }] }],
    ["/import", { rows: [] }],
    ["/import", { rows: [{ row: 0, name: "Dr. A" }] }],
    ["/import", { rows: [{ row: 2, name: "Dr. A", clientTypeId: "7" }] }],
  ])("rejects a bad %s body %p", async (url, body) => {
    // Arrange / Act
    const res = await send("post", url, USERS.admin, body);

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe("VALIDATION_FAILED");
  });
});

describe("account routes: type counts", () => {
  it("counts clients per type for any signed-in user", async () => {
    // Arrange
    accountService.typeCounts.mockResolvedValue({ total: 3, byType: [] });

    // Act
    const res = await send("get", "/type-counts", USERS.employee);

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ total: 3, byType: [] });
    expect(accountService.typeCounts).toHaveBeenCalledWith(
      expect.objectContaining({ id: USERS.employee.id, roleCode: "EMPLOYEE" }),
      expect.any(Object),
    );
  });
});
