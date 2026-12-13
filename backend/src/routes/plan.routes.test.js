const request = require("supertest");

jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../services/plan.service");
jest.mock("../services/companyModule.service");

const db = require("../config/db");
const app = require("../app");
const planService = require("../services/plan.service");
const companyModuleService = require("../services/companyModule.service");
const permissionService = require("../services/permission.service");
const { XHR, USERS, authCookie } = require("../../test/helpers/apiHarness");

function send(method, url, user, body) {
  const req = request(app)[method](`/api/v1${url}`)
    .set("Cookie", authCookie(user || USERS.superAdmin)).set(XHR)
    .set("User-Agent", "jest-agent");
  return body === undefined ? req : req.send(body);
}

const PLAN = { name: "Growth", modules: ["REPORTS"] };

beforeEach(() => {
  db.reset();
  jest.clearAllMocks();
});

describe("plan routes", () => {
  it("lists plans for the SUPER_ADMIN", async () => {
    // Arrange
    planService.list.mockResolvedValue([{ code: "STARTUP" }]);

    // Act
    const res = await send("get", "/plans");

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([{ code: "STARTUP" }]);
  });

  it("lists every module with its group", async () => {
    // Act
    const res = await send("get", "/plans/modules");

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.data.groups.map((g) => g.key))
      .toEqual(["CORE", "FIELD_WORK", "HR", "INSIGHTS"]);
    expect(res.body.data.modules[0]).toEqual({
      key: "PEOPLE",
      name: "People & teams",
      description: "Users, roles, Reports to, invites",
      group: "CORE",
      core: true,
      comingSoon: false,
    });
  });

  it.each([USERS.admin, USERS.manager, USERS.employee])("refuses everyone else", async (user) => {
    // Act
    const res = await send("get", "/plans", user);

    // Assert
    expect(res.status).toBe(403);
    expect(planService.list).not.toHaveBeenCalled();
  });

  it("adds a plan with 201", async () => {
    // Arrange
    planService.create.mockResolvedValue({ id: 4 });

    // Act
    const res = await send("post", "/plans", USERS.superAdmin, PLAN);

    // Assert
    expect(res.status).toBe(201);
    expect(planService.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 1, userAgent: "jest-agent" }),
      PLAN,
    );
  });

  it.each([
    [{ modules: [] }],
    [{ name: "X", modules: ["lower"] }],
    [{ name: "X", modules: [], userLimit: 0 }],
    [{ name: "X", modules: [], pricePerUser: -1 }],
  ])("refuses a bad plan %p", async (body) => {
    // Act
    const res = await send("post", "/plans", USERS.superAdmin, body);

    // Assert
    expect(res.status).toBe(400);
    expect(planService.create).not.toHaveBeenCalled();
  });

  it("saves a plan by id", async () => {
    // Arrange
    planService.update.mockResolvedValue({ id: 4 });

    // Act
    const res = await send("put", "/plans/4", USERS.superAdmin, PLAN);

    // Assert
    expect(res.status).toBe(200);
    expect(planService.update).toHaveBeenCalledWith(expect.anything(), 4, PLAN);
  });
});

describe("company modules routes", () => {
  it("reads a company's modules", async () => {
    // Arrange
    companyModuleService.getCompanyModules.mockResolvedValue({ plan: { code: "STARTUP" } });

    // Act
    const res = await send("get", "/companies/5/modules");

    // Assert
    expect(res.status).toBe(200);
    expect(companyModuleService.getCompanyModules).toHaveBeenCalledWith(5);
  });

  it("saves modules for the company in the URL", async () => {
    // Arrange
    companyModuleService.saveModules.mockResolvedValue({});

    // Act
    const res = await send("put", "/companies/5/modules", USERS.superAdmin, {
      modules: { REPORTS: false },
    });

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Modules saved.");
    expect(companyModuleService.saveModules).toHaveBeenCalledWith(
      expect.objectContaining({ companyId: 5, userId: 1 }),
      { REPORTS: false },
    );
  });

  it.each([{}, { modules: {} }, { modules: { REPORTS: "yes" } }])(
    "refuses a bad modules body %p",
    async (body) => {
      // Act
      const res = await send("put", "/companies/5/modules", USERS.superAdmin, body);

      // Assert
      expect(res.status).toBe(400);
      expect(companyModuleService.saveModules).not.toHaveBeenCalled();
    },
  );

  it("resets modules to the plan", async () => {
    // Arrange
    companyModuleService.resetToPlan.mockResolvedValue({});

    // Act
    const res = await send("post", "/companies/5/modules/reset");

    // Assert
    expect(res.status).toBe(200);
    expect(companyModuleService.resetToPlan)
      .toHaveBeenCalledWith(expect.objectContaining({ companyId: 5 }));
  });

  it("changes the plan", async () => {
    // Arrange
    companyModuleService.changePlan.mockResolvedValue({});

    // Act
    const res = await send("put", "/companies/5/plan", USERS.superAdmin, { plan: "ENTERPRISE" });

    // Assert
    expect(res.status).toBe(200);
    expect(companyModuleService.changePlan)
      .toHaveBeenCalledWith(expect.objectContaining({ companyId: 5 }), "ENTERPRISE");
  });

  it("refuses a company admin", async () => {
    // Act
    const res = await send("get", "/companies/2/modules", USERS.admin);

    // Assert
    expect(res.status).toBe(403);
  });
});

describe("company Role access routes", () => {
  beforeEach(() => {
    jest.spyOn(permissionService, "getGrid").mockResolvedValue({ role: "MANAGER", modules: [] });
    jest.spyOn(permissionService, "saveGrid").mockResolvedValue({ role: "MANAGER", modules: [] });
    jest.spyOn(permissionService, "resetRole").mockResolvedValue({ role: "EMPLOYEE", modules: [] });
    jest.spyOn(permissionService, "copyFrom").mockResolvedValue(undefined);
    jest.spyOn(permissionService, "history").mockResolvedValue({ items: [], total: 0 });
  });

  it("reads one role's grid", async () => {
    // Act
    const res = await send("get", "/companies/5/permissions?role=MANAGER");

    // Assert
    expect(res.status).toBe(200);
    expect(permissionService.getGrid).toHaveBeenCalledWith(5, "MANAGER");
  });

  it("saves, resets and copies for the company in the URL", async () => {
    // Arrange
    const modules = [{ key: "REPORTS", actions: [], scope: "TEAM" }];

    // Act
    const saved = await send("put", "/companies/5/permissions", USERS.superAdmin, {
      role: "MANAGER", modules,
    });
    const reset = await send("post", "/companies/5/permissions/reset", USERS.superAdmin, {
      role: "EMPLOYEE",
    });
    const copied = await send("post", "/companies/5/permissions/copy", USERS.superAdmin, {
      fromCompanyId: 7,
    });

    // Assert
    expect([saved.status, reset.status, copied.status]).toEqual([200, 200, 200]);
    expect(permissionService.saveGrid).toHaveBeenCalledWith(
      expect.objectContaining({ companyId: 5, userId: 1 }),
      "MANAGER",
      modules,
    );
    expect(permissionService.resetRole)
      .toHaveBeenCalledWith(expect.objectContaining({ companyId: 5 }), "EMPLOYEE");
    expect(permissionService.copyFrom)
      .toHaveBeenCalledWith(expect.objectContaining({ companyId: 5 }), 7);
  });

  it("reads the change history", async () => {
    // Act
    const res = await send("get", "/companies/5/permissions/history?page=2");

    // Assert
    expect(res.status).toBe(200);
    expect(permissionService.history).toHaveBeenCalledWith(5, 2);
  });

  it.each([
    ["get", "/companies/5/permissions?role=ADMIN", undefined],
    ["put", "/companies/5/permissions", { role: "MANAGER", modules: [] }],
    ["put", "/companies/5/permissions", { role: "MANAGER", modules: [{ key: "X1", actions: [] }] }],
    ["post", "/companies/5/permissions/copy", { fromCompanyId: "x" }],
  ])("refuses a bad request %s %s", async (method, url, body) => {
    // Act
    const res = await send(method, url, USERS.superAdmin, body);

    // Assert
    expect(res.status).toBe(400);
  });

  it("is WorKiya only", async () => {
    // Act
    const res = await send("get", "/companies/2/permissions?role=MANAGER", USERS.admin);

    // Assert
    expect(res.status).toBe(403);
  });
});

describe("company page route", () => {
  it("gives the Super Admin a company's page and refuses others", async () => {
    // Arrange
    const companyPage = jest.requireActual("../services/companyPage.service");
    const spy = jest.spyOn(companyPage, "overview").mockResolvedValue({ company: { Id: 5 } });

    // Act
    const res = await send("get", "/companies/5/overview");
    const refused = await send("get", "/companies/2/overview", USERS.admin);

    // Assert
    expect(res.status).toBe(200);
    expect(spy).toHaveBeenCalledWith(5);
    expect(refused.status).toBe(403);
    spy.mockRestore();
  });
});
