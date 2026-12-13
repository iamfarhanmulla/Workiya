const request = require("supertest");

jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../services/companySetup.service");
jest.mock("../services/designation.service");
jest.mock("../services/clientType.service");
jest.mock("../services/companyModule.service");

const db = require("../config/db");
const app = require("../app");
const companySetupService = require("../services/companySetup.service");
const designationService = require("../services/designation.service");
const clientTypeService = require("../services/clientType.service");
const companyModuleService = require("../services/companyModule.service");
const AppError = require("../utils/AppError");
const { XHR, USERS, authCookie } = require("../../test/helpers/apiHarness");

const URL = "/api/v1/setup";

function send(method, url, user, body) {
  const req = request(app)[method](`${URL}${url}`).set("Cookie", authCookie(user)).set(XHR)
    .set("User-Agent", "jest-agent");
  return body === undefined ? req : req.send(body);
}

const ADMIN_CTX = expect.objectContaining({
  companyId: 2, userId: USERS.admin.id, userAgent: "jest-agent",
});
const SUPER_CTX = expect.objectContaining({
  companyId: 5, userId: USERS.superAdmin.id, userAgent: "jest-agent",
});

beforeEach(() => {
  db.reset();
  companyModuleService.enabledKeys.mockResolvedValue(["PEOPLE", "REPORTS"]);
});

describe("setup routes: reads", () => {
  it.each([
    ["/", companySetupService.getSetup, { industry: "PHARMA" }],
    ["/designations", designationService.list, [{ id: 5 }]],
    ["/client-types", clientTypeService.list, [{ id: 7 }]],
  ])("GET %s is open to any signed-in user of the company", async (url, read, data) => {
    // Arrange
    read.mockResolvedValue(data);

    // Act
    const res = await send("get", url, USERS.employee);

    // Assert
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, data, errorCode: null });
    expect(read).toHaveBeenCalledWith(2);
  });

  it("adds the keys of the company's modules to its setup", async () => {
    // Arrange
    companySetupService.getSetup.mockResolvedValue({ industry: "PHARMA" });

    // Act
    const res = await send("get", "/", USERS.manager);

    // Assert
    expect(res.body.data).toMatchObject({ industry: "PHARMA", modules: ["PEOPLE", "REPORTS"] });
    expect(res.body.data.access.REPORTS).toEqual({ actions: ["VIEW"], scope: "TEAM" });
    expect(companyModuleService.enabledKeys).toHaveBeenCalledWith(2);
  });

  it("reads the company a SUPER_ADMIN names", async () => {
    // Arrange
    companySetupService.getSetup.mockResolvedValue({});

    // Act
    const res = await send("get", "/?companyId=5", USERS.superAdmin);

    // Assert
    expect(res.status).toBe(200);
    expect(companySetupService.getSetup).toHaveBeenCalledWith(5);
  });

  it("asks a SUPER_ADMIN to name a company", async () => {
    // Arrange / Act
    const res = await send("get", "/designations", USERS.superAdmin);

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe("COMPANY_REQUIRED");
    expect(designationService.list).not.toHaveBeenCalled();
  });

  it("refuses another company to an ADMIN", async () => {
    // Arrange / Act
    const res = await send("get", "/client-types?companyId=3", USERS.admin);

    // Assert
    expect(res.status).toBe(403);
    expect(clientTypeService.list).not.toHaveBeenCalled();
  });

  it("requires a login", async () => {
    // Arrange / Act
    const res = await request(app).get(URL).set(XHR);

    // Assert
    expect(res.status).toBe(401);
  });
});

describe("setup routes: industry and features", () => {
  it("applies an industry for a SUPER_ADMIN", async () => {
    // Arrange
    companySetupService.applyIndustry.mockResolvedValue({ added: {} });
    const body = { companyId: 5, industry: "PHARMA", features: { territory: false } };

    // Act
    const res = await send("put", "/industry", USERS.superAdmin, body);

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Industry setup applied.");
    expect(companySetupService.applyIndustry).toHaveBeenCalledWith(SUPER_CTX, body);
  });

  it.each([
    ["put", "/industry", { industry: "PHARMA" }],
    ["put", "/features", { features: { territory: true } }],
  ])("refuses a company ADMIN: %s %s (WorKiya decides the industry)", async (method, url, body) => {
    // Act
    const res = await send(method, url, USERS.admin, body);

    // Assert
    expect(res.status).toBe(403);
    expect(companySetupService.applyIndustry).not.toHaveBeenCalled();
    expect(companySetupService.saveFeatures).not.toHaveBeenCalled();
  });

  it("applies an industry to the company a SUPER_ADMIN names in the body", async () => {
    // Arrange
    companySetupService.applyIndustry.mockResolvedValue({});

    // Act
    await send("put", "/industry", USERS.superAdmin, { companyId: 5, industry: "FMCG" });

    // Assert
    expect(companySetupService.applyIndustry.mock.calls[0][0])
      .toMatchObject({ companyId: 5, userId: USERS.superAdmin.id });
  });

  it.each([
    [{ industry: "BAKERY" }],
    [{ industry: "PHARMA", features: { territory: "yes" } }],
    [{ industry: "PHARMA", features: { colour: true } }],
  ])("rejects an invalid industry body %p", async (body) => {
    // Arrange / Act
    const res = await send("put", "/industry", USERS.superAdmin, { companyId: 5, ...body });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe("VALIDATION_FAILED");
    expect(companySetupService.applyIndustry).not.toHaveBeenCalled();
  });

  it("saves features for a SUPER_ADMIN", async () => {
    // Arrange
    companySetupService.saveFeatures.mockResolvedValue({ features: { territory: true } });
    const body = { companyId: 5, features: { territory: true } };

    // Act
    const res = await send("put", "/features", USERS.superAdmin, body);

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Features saved.");
    expect(companySetupService.saveFeatures)
      .toHaveBeenCalledWith(SUPER_CTX, { territory: true });
  });

  it("asks for at least one feature", async () => {
    // Arrange / Act
    const res = await send("put", "/features", USERS.superAdmin, { companyId: 5, features: {} });

    // Assert
    expect(res.status).toBe(400);
    expect(companySetupService.saveFeatures).not.toHaveBeenCalled();
  });
});

describe("setup routes: admin-only writes", () => {
  it.each([
    ["put", "/industry", { industry: "PHARMA" }],
    ["put", "/features", { features: { territory: true } }],
    ["post", "/designations", { name: "ASM", accessRole: "MANAGER" }],
    ["put", "/designations/order", { ids: [1] }],
    ["put", "/designations/5", { name: "ASM", accessRole: "MANAGER" }],
    ["delete", "/designations/5", undefined],
    ["post", "/client-types", { singular: "Doctor", plural: "Doctors" }],
    ["put", "/client-types/7", { singular: "Doctor", plural: "Doctors" }],
    ["delete", "/client-types/7", undefined],
    ["post", "/client-types/7/categories", { name: "VIP" }],
    ["put", "/categories/11", { name: "VIP" }],
    ["delete", "/categories/11", undefined],
  ])("refuses a MANAGER: %s %s", async (method, url, body) => {
    // Arrange / Act
    const res = await send(method, url, USERS.manager, body);

    // Assert
    expect(res.status).toBe(403);
  });
});

describe("setup routes: designations and client types", () => {
  it.each([
    ["post", "/designations", { name: "ASM", accessRole: "MANAGER" },
      designationService.create, [ADMIN_CTX, { name: "ASM", accessRole: "MANAGER" }],
      201, "Designation added."],
    ["put", "/designations/order", { ids: [5, 4] }, designationService.reorder,
      [ADMIN_CTX, [5, 4]], 200, "Order saved."],
    ["put", "/designations/5", { name: "ASM", accessRole: "EMPLOYEE" },
      designationService.update, [ADMIN_CTX, 5, { name: "ASM", accessRole: "EMPLOYEE" }],
      200, "Designation saved."],
    ["delete", "/designations/5", undefined, designationService.remove, [ADMIN_CTX, 5],
      200, "Designation deleted."],
    ["post", "/client-types", { singular: "Doctor", plural: "Doctors", icon: "stethoscope" },
      clientTypeService.createType,
      [ADMIN_CTX, { singular: "Doctor", plural: "Doctors", icon: "stethoscope" }],
      201, "Client type added."],
    ["put", "/client-types/7", { singular: "Doctor", plural: "Doctors" },
      clientTypeService.updateType, [ADMIN_CTX, 7, { singular: "Doctor", plural: "Doctors" }],
      200, "Client type saved."],
    ["delete", "/client-types/7", undefined, clientTypeService.removeType, [ADMIN_CTX, 7],
      200, "Client type deleted."],
    ["post", "/client-types/7/categories", { name: "VIP", visitsPerMonth: "3" },
      clientTypeService.createCategory, [ADMIN_CTX, 7, { name: "VIP", visitsPerMonth: 3 }],
      201, "Category added."],
    ["put", "/categories/11", { name: "VIP", visitsPerMonth: "", color: "amber" },
      clientTypeService.updateCategory,
      [ADMIN_CTX, 11, { name: "VIP", visitsPerMonth: null, color: "amber" }],
      200, "Category saved."],
    ["delete", "/categories/11", undefined, clientTypeService.removeCategory, [ADMIN_CTX, 11],
      200, "Category deleted."],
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
    ["post", "/designations", { name: " ", accessRole: "MANAGER" }],
    ["post", "/designations", { name: "ASM", accessRole: "ADMIN" }],
    ["put", "/designations/order", { ids: [] }],
    ["put", "/designations/abc", { name: "ASM", accessRole: "MANAGER" }],
    ["post", "/client-types", { singular: "Doctor", plural: "Doctors", icon: "Bad Icon" }],
    ["post", "/client-types/7/categories", { name: "VIP", visitsPerMonth: 40 }],
    ["put", "/categories/11", { name: "VIP", color: "pink" }],
    ["delete", "/categories/0", undefined],
  ])("rejects %s %s with a bad body %p", async (method, url, body) => {
    // Arrange / Act
    const res = await send(method, url, USERS.admin, body);

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe("VALIDATION_FAILED");
  });

  it("passes a service conflict through as the standard error wrapper", async () => {
    // Arrange
    designationService.remove.mockRejectedValue(
      new AppError(409, "CONFLICT", "2 people have this designation. Change theirs first."),
    );

    // Act
    const res = await send("delete", "/designations/5", USERS.admin);

    // Assert
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({
      success: false,
      data: null,
      errorCode: "CONFLICT",
      message: "2 people have this designation. Change theirs first.",
    });
  });
});
