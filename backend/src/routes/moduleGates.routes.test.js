const request = require("supertest");

jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../services/companyModule.service");
jest.mock("../services/missedVisits.service");

const db = require("../config/db");
const app = require("../app");
const companyModuleService = require("../services/companyModule.service");
const missedVisitsService = require("../services/missedVisits.service");
const { XHR, USERS, authCookie } = require("../../test/helpers/apiHarness");

function send(method, url, user = USERS.admin, body = {}) {
  const req = request(app)[method](`/api/v1${url}`).set("Cookie", authCookie(user)).set(XHR);
  return method === "get" ? req : req.send(body);
}

beforeEach(() => {
  db.reset();
  jest.clearAllMocks();
  companyModuleService.isEnabled.mockResolvedValue(false);
});

// Each route of a module the company does not have is refused before any work is done.
describe("routes of a switched-off module", () => {
  it.each([
    ["get", "/reports/coverage?month=2026-11", "REPORTS"],
    ["get", "/reports/trend", "REPORTS"],
    ["post", "/visit-plans/preview", "VISIT_PLANS"],
    ["post", "/visit-plans", "VISIT_PLANS"],
    ["get", "/territory/summary", "TERRITORY"],
    ["post", "/territory/branches", "TERRITORY"],
    ["post", "/accounts/import", "EXCEL_IMPORT"],
    ["post", "/accounts/import/areas", "EXCEL_IMPORT"],
    ["post", "/invites/import/check", "EXCEL_IMPORT"],
    ["post", "/invites/import", "EXCEL_IMPORT"],
  ])("%s %s needs %s", async (method, url, key) => {
    // Act
    const res = await send(method, url);

    // Assert
    expect(res.status).toBe(403);
    expect(res.body.errorCode).toBe("MODULE_DISABLED");
    expect(companyModuleService.isEnabled).toHaveBeenCalledWith(2, key);
    expect(db.calls).toHaveLength(0);
  });

  it("still lets the SUPER_ADMIN in (support keeps reaching the kept data)", async () => {
    // Act
    const res = await send("get", "/territory/summary?companyId=2", USERS.superAdmin);

    // Assert
    expect(res.status).not.toBe(403);
    expect(companyModuleService.isEnabled).not.toHaveBeenCalled();
  });

  it("keeps marking missed visits open: it belongs to visits, a core module", async () => {
    // Arrange
    missedVisitsService.markMissed.mockResolvedValue({ marked: 0, companies: 1 });

    // Act
    const res = await send("post", "/visit-plans/mark-missed");

    // Assert
    expect(res.status).toBe(200);
    expect(companyModuleService.isEnabled).not.toHaveBeenCalled();
  });
});
