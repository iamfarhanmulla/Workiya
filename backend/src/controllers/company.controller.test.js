jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../services/changeAudit");
const ADMIN = {
  firstName: "Meera", lastName: "", email: "meera@acme.test", phoneNumber: "",
};
jest.mock("../services/newCompany.service", () => ({
  checkNewCompany: jest.fn(),
  setUp: jest.fn(),
  messageFor: jest.fn(() => "All set."),
}));
jest.mock("../services/companyModule.service");

const request = require("supertest");
const db = require("../config/db");
const app = require("../app");
const newCompany = require("../services/newCompany.service");
const companyModuleService = require("../services/companyModule.service");
const AppError = require("../utils/AppError");
const {
  XHR, USERS, authCookie, rows, affected,
} = require("../../test/helpers/apiHarness");

function call(method, url, user = USERS.superAdmin) {
  return request(app)[method](`/api/v1${url}`).set(XHR).set("Cookie", authCookie(user));
}

function uniqueViolation() {
  return Object.assign(new Error("duplicate key"), { code: "23505" });
}

beforeEach(() => {
  db.reset();
  jest.clearAllMocks();
  newCompany.checkNewCompany.mockResolvedValue(ADMIN);
  newCompany.setUp.mockResolvedValue({
    industryApplied: true, invite: { added: true, emailSent: true },
  });
  companyModuleService.findPlan.mockImplementation(async (code) => ({ code }));
  companyModuleService.changePlan.mockResolvedValue({});
});

describe("company.controller reads", () => {
  it("counts employees and managers by role code, not hard-coded role ids", async () => {
    // Arrange
    db.reset([rows({
      Id: 2, TotalUsers: 3, IsActive: true, AdminState: "ACTIVE", LastSignInAt: new Date(),
    })]);
    companyModuleService.enabledByCompany.mockResolvedValue(new Map([[2, ["REPORTS"]]]));

    // Act
    const res = await call("get", "/companies");

    // Assert
    expect(res.body.data).toEqual([expect.objectContaining({
      Id: 2, TotalUsers: 3, Modules: ["REPORTS"], Attention: [], Health: "ACTIVE",
    })]);
    expect(db.calls[0].text).toContain("code = @employeeCode");
    expect(db.calls[0].text).toContain("code = @managerCode");
    expect(db.calls[0].text).toContain("c.updated_at AS \"UpdatedAtUtc\"");
    expect(db.calls[0].params).toEqual({
      employeeCode: "EMPLOYEE",
      managerCode: "MANAGER",
      superAdminCode: "SUPER_ADMIN",
      adminCode: "ADMIN",
    });
  });

  it("tells which companies need attention and why", async () => {
    // Arrange
    db.reset([rows(
      {
        Id: 4, IsActive: true, AdminState: "NONE", CreatedAtUtc: new Date(), LastSignInAt: null,
      },
      { Id: 5, IsActive: false, AdminState: "NONE" },
    )]);
    companyModuleService.enabledByCompany.mockResolvedValue(new Map());

    // Act
    const res = await call("get", "/companies");

    // Assert
    expect(res.body.data[0]).toMatchObject({
      Modules: [], Attention: [{ type: "NO_ADMIN" }], Health: "NO_ADMIN",
    });
    expect(res.body.data[1]).toMatchObject({ Attention: [], Health: "INACTIVE" });
  });

  it.each([
    [[rows()], 404],
    [[rows({ Id: 2 })], 200],
  ])("reads one company", async (responses, status) => {
    // Arrange
    db.reset(responses);

    // Act
    const res = await call("get", "/companies/2");

    // Assert
    expect(res.status).toBe(status);
    expect(db.calls[0].params).toMatchObject({ id: "2" });
  });
});

describe("company.controller create", () => {
  const BODY = {
    name: "Acme Health, Inc.",
    industry: "PHARMA",
    admin: { firstName: "Meera", email: "meera@acme.test" },
  };

  it(
    "derives a URL-safe key, creates the company, then sets it up and invites its admin",
    async () => {
      // Arrange
      db.reset([rows(), rows({ id: 5 })]);

      // Act
      const res = await call("post", "/companies").send(BODY);

      // Assert
      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        success: true, message: "All set.", id: 5, adminInvite: { added: true, emailSent: true },
      });
      expect(db.calls[1].params).toMatchObject({
        name: "Acme Health, Inc.", key: "acme-health-inc", plan: "STARTUP", city: null, actorId: 1,
      });
      expect(newCompany.checkNewCompany).toHaveBeenCalledWith(expect.objectContaining(BODY));
      expect(newCompany.setUp).toHaveBeenCalledWith(
        expect.objectContaining({ id: USERS.superAdmin.id }),
        expect.objectContaining({ ip: expect.any(String) }),
        5,
        { industry: "PHARMA", admin: ADMIN, plan: "STARTUP" },
      );
    },
  );

  it("saves the chosen plan in capitals and starts the company from it", async () => {
    // Arrange
    db.reset([rows(), rows({ id: 5 })]);

    // Act
    const res = await call("post", "/companies").send({ ...BODY, plan: "enterprise" });

    // Assert
    expect(res.status).toBe(201);
    expect(companyModuleService.findPlan).toHaveBeenCalledWith("ENTERPRISE");
    expect(db.calls[1].params).toMatchObject({ plan: "ENTERPRISE" });
    expect(newCompany.setUp.mock.calls[0][3]).toMatchObject({ plan: "ENTERPRISE" });
  });

  it("refuses an unknown plan before saving anything", async () => {
    // Arrange
    companyModuleService.findPlan.mockRejectedValueOnce(
      new AppError(400, "VALIDATION_FAILED", "Unknown plan."),
    );

    // Act
    const res = await call("post", "/companies").send({ ...BODY, plan: "GOLD" });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, message: "Unknown plan." });
    expect(db.calls).toHaveLength(0);
  });

  it("refuses a form the new-company rules reject, before saving anything", async () => {
    // Arrange
    newCompany.checkNewCompany.mockRejectedValueOnce(
      new AppError(409, "CONFLICT", "Someone already uses the admin's email."),
    );

    // Act
    const res = await call("post", "/companies").send(BODY);

    // Assert
    expect(res.status).toBe(409);
    expect(res.body)
      .toEqual({ success: false, message: "Someone already uses the admin's email." });
    expect(db.calls).toHaveLength(0);
    expect(newCompany.setUp).not.toHaveBeenCalled();
  });

  it.each([
    [{}, [], 400],
    [BODY, [rows({ id: 1 })], 409],
    [BODY, [rows(), uniqueViolation()], 409],
  ])("rejects a company create %p", async (body, responses, status) => {
    // Arrange
    db.reset(responses);

    // Act
    const res = await call("post", "/companies").send(body);

    // Assert
    expect(res.status).toBe(status);
    expect(newCompany.setUp).not.toHaveBeenCalled();
  });

  it("answers 409 with the duplicate-key message", async () => {
    // Arrange
    db.reset([rows({ id: 1 })]);

    // Act
    const res = await call("post", "/companies").send({ ...BODY, key: "acme" });

    // Assert
    expect(res.body)
      .toEqual({ success: false, message: "A company with this key already exists." });
  });

  it("finds an existing key in any case (company codes are case-insensitive)", async () => {
    // Arrange
    db.reset([rows({ id: 1 })]);

    // Act
    await call("post", "/companies").send({ ...BODY, key: "Acme" });

    // Assert
    expect(db.calls[0].text).toContain("lower(key) = lower(@key)");
  });

  it.each([["WORKIYA-ADMIN"], [" workiya admin "], ["Workiya-Admin"]])(
    "refuses the reserved platform code %p as a company key",
    async (key) => {
      // Act
      const res = await call("post", "/companies").send({ ...BODY, key });

      // Assert
      expect(res.status).toBe(400);
      expect(res.body).toEqual({
        success: false,
        message: "WORKIYA-ADMIN is reserved for WorKiya. Choose another company code.",
        errorCode: "VALIDATION_FAILED",
      });
      expect(db.calls).toHaveLength(0);
    },
  );
});

describe("company.controller update, status and delete", () => {
  it.each([
    [[rows()], 404],
    [[rows({ id: 2 }), affected(1)], 200],
  ])("updates a company", async (responses, status) => {
    // Arrange
    db.reset(responses);

    // Act
    const res = await call("put", "/companies/2").send({ name: "New" });

    // Assert
    expect(res.status).toBe(status);
  });

  it("refuses to rename a company to the reserved platform code", async () => {
    // Act
    const res = await call("put", "/companies/2").send({ name: "New", key: " workiya-admin" });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe("VALIDATION_FAILED");
    expect(db.calls).toHaveLength(0);
  });

  it("answers 409 when the new key is already another company's (any case)", async () => {
    // Arrange
    db.reset([rows({ id: 2 }), uniqueViolation()]);

    // Act
    const res = await call("put", "/companies/2").send({ name: "New", key: "Acme" });

    // Assert
    expect(res.status).toBe(409);
    expect(res.body.message).toBe("A company with this key already exists.");
  });

  it("writes every column, defaulting missing ones to NULL and isActive to true", async () => {
    // Arrange
    db.reset([rows({ id: 2 }), affected(1)]);

    // Act
    const res = await call("put", "/companies/2").send({ name: "New", key: "new" });

    // Assert
    expect(res.body).toEqual({ success: true, message: "Company updated." });
    expect(db.calls[1].params).toMatchObject({
      id: "2", name: "New", key: "new", isActive: true, actorId: 1,
    });
    expect(db.calls[1].text).not.toContain("plan");
    expect(companyModuleService.changePlan).not.toHaveBeenCalled();
  });

  it("moves the company to a new plan through the modules service", async () => {
    // Arrange
    db.reset([rows({ id: 2, Plan: "STARTUP" }), affected(1)]);

    // Act
    const res = await call("put", "/companies/2").send({ name: "New", plan: "Enterprise" });

    // Assert
    expect(res.status).toBe(200);
    expect(companyModuleService.changePlan).toHaveBeenCalledWith(
      expect.objectContaining({ companyId: 2, userId: 1 }),
      "ENTERPRISE",
    );
  });

  it("leaves the modules alone when the plan is the same", async () => {
    // Arrange
    db.reset([rows({ id: 2, Plan: "STARTUP" }), affected(1)]);

    // Act
    await call("put", "/companies/2").send({ name: "New", plan: "STARTUP" });

    // Assert
    expect(companyModuleService.changePlan).not.toHaveBeenCalled();
  });

  it("refuses an unknown plan on edit without saving", async () => {
    // Arrange
    db.reset([rows({ id: 2, Plan: "STARTUP" })]);
    companyModuleService.findPlan.mockRejectedValueOnce(
      new AppError(400, "VALIDATION_FAILED", "Unknown plan."),
    );

    // Act
    const res = await call("put", "/companies/2").send({ name: "New", plan: "GOLD" });

    // Assert
    expect(res.status).toBe(400);
    expect(db.calls).toHaveLength(1);
  });

  it.each([
    [{ isActive: true }, 200, "Company activated."],
    [{ isActive: false }, 200, "Company deactivated."],
    [{}, 400, "isActive is required."],
  ])("toggles company status %p", async (body, status, message) => {
    // Arrange
    db.reset([affected(1)]);

    // Act
    const res = await call("patch", "/companies/2/status").send(body);

    // Assert
    expect(res.status).toBe(status);
    expect(res.body.message).toBe(message);
  });

  it("soft-deletes a company", async () => {
    // Arrange
    db.reset([affected(1)]);

    // Act
    const res = await call("delete", "/companies/2");

    // Assert
    expect(res.body.message).toBe("Company deleted.");
    expect(db.calls[0].text).toContain("is_deleted = true, is_active = false");
  });

  it.each([
    ["get", "/companies"],
    ["get", "/companies/2"],
    ["post", "/companies"],
    ["put", "/companies/2"],
    ["patch", "/companies/2/status"],
    ["delete", "/companies/2"],
  ])("returns 500 for %s %s", async (method, url) => {
    // Arrange
    db.reset([new Error("db down")]);

    // Act
    const res = await call(method, url).send({ name: "Acme", isActive: true });

    // Assert
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ success: false, message: "Database error." });
  });
});
