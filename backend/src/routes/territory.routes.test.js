const request = require("supertest");

jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../services/territory.service");
jest.mock("../services/companyModule.service");

const db = require("../config/db");
const app = require("../app");
const companyModuleService = require("../services/companyModule.service");
const territoryService = require("../services/territory.service");
const { XHR, USERS, authCookie } = require("../../test/helpers/apiHarness");

const URL = "/api/v1/territory";

function send(method, url, user, body) {
  const req = request(app)[method](`${URL}${url}`).set("Cookie", authCookie(user)).set(XHR);
  return body === undefined ? req : req.send(body);
}

const ADMIN_CTX = expect.objectContaining({ companyId: 2, userId: USERS.admin.id });
const AREA = { branchId: 3, name: "Ozar" };

beforeEach(() => {
  companyModuleService.isEnabled.mockResolvedValue(true);
  db.reset();
});

describe("territory routes: reads", () => {
  it.each([
    ["/summary", territoryService.summary, [2]],
    ["/branches", territoryService.listBranches, [2]],
    ["/areas", territoryService.listAreas, [2, { branchId: undefined }]],
    ["/areas?branchId=3", territoryService.listAreas, [2, { branchId: 3 }]],
  ])("GET %s is open to an EMPLOYEE of the company", async (url, read, args) => {
    // Arrange
    read.mockResolvedValue([]);

    // Act
    const res = await send("get", url, USERS.employee);

    // Assert
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, data: [] });
    expect(read).toHaveBeenCalledWith(...args);
  });

  it("rejects a bad branch filter", async () => {
    // Arrange / Act
    const res = await send("get", "/areas?branchId=abc", USERS.admin);

    // Assert
    expect(res.status).toBe(400);
    expect(territoryService.listAreas).not.toHaveBeenCalled();
  });
});

describe("territory routes: writes", () => {
  it.each([
    ["post", "/branches", { name: "Nashik 1" }],
    ["put", "/branches/3", { name: "Nashik 1" }],
    ["delete", "/branches/3", undefined],
    ["post", "/areas", AREA],
    ["put", "/areas/6", AREA],
    ["delete", "/areas/6", undefined],
  ])("refuses a MANAGER: %s %s", async (method, url, body) => {
    // Arrange / Act
    const res = await send(method, url, USERS.manager, body);

    // Assert
    expect(res.status).toBe(403);
  });

  it.each([
    ["post", "/branches", { name: " Nashik 1 ", state: "" }, territoryService.createBranch,
      [ADMIN_CTX, { name: "Nashik 1", state: null }], 201, "Saved."],
    ["put", "/branches/3", { name: "Nashik", isActive: false }, territoryService.updateBranch,
      [ADMIN_CTX, 3, { name: "Nashik", isActive: false }], 200, "Saved."],
    ["delete", "/branches/3", undefined, territoryService.removeBranch, [ADMIN_CTX, 3],
      200, "Deleted."],
    ["post", "/areas", { ...AREA, distanceKm: "12.5", userIds: [30] },
      territoryService.createArea,
      [ADMIN_CTX, {
        ...AREA, areaType: "LOCAL", distanceKm: 12.5, userIds: [30],
      }],
      201, "Area saved."],
    ["put", "/areas/6", { ...AREA, areaType: "OVERNIGHT", distanceKm: "" },
      territoryService.updateArea,
      [ADMIN_CTX, 6, { ...AREA, areaType: "OVERNIGHT", distanceKm: null }],
      200, "Area saved."],
    ["delete", "/areas/6", undefined, territoryService.removeArea, [ADMIN_CTX, 6],
      200, "Area deleted."],
  ])("%s %s calls the service", async (method, url, body, fn, args, status, message) => {
    // Arrange
    fn.mockResolvedValue({ id: 1 });

    // Act
    const res = await send(method, url, USERS.admin, body);

    // Assert
    expect(res.status).toBe(status);
    expect(res.body.message).toBe(message);
    expect(fn).toHaveBeenCalledWith(...args);
  });

  it.each([
    ["post", "/branches", { name: "" }],
    ["post", "/areas", { name: "Ozar" }],
    ["post", "/areas", { ...AREA, areaType: "FAR" }],
    ["post", "/areas", { ...AREA, distanceKm: 6000 }],
    ["put", "/areas/6", { ...AREA, userIds: [0] }],
    ["delete", "/areas/x", undefined],
  ])("rejects %s %s with a bad body %p", async (method, url, body) => {
    // Arrange / Act
    const res = await send(method, url, USERS.admin, body);

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe("VALIDATION_FAILED");
  });
});
