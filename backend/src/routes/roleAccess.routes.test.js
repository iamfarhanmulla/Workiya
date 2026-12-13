const request = require("supertest");

jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../services/account.service");
jest.mock("../services/report.service");
jest.mock("../services/companyModule.service");
jest.mock("../services/territory.service");

const app = require("../app");
const permissionRepository = require("../repositories/permission.repository");
const accountService = require("../services/account.service");
const reportService = require("../services/report.service");
const companyModuleService = require("../services/companyModule.service");
const { XHR, USERS, authCookie } = require("../../test/helpers/apiHarness");

function send(method, url, user, body) {
  const req = request(app)[method](`/api/v1${url}`).set("Cookie", authCookie(user)).set(XHR);
  return body === undefined ? req : req.send(body);
}

// The company's stored Role access rows for the next request.
const stored = (...rows) => permissionRepository.listForRole.mockResolvedValueOnce(rows);

beforeEach(() => {
  jest.clearAllMocks();
  permissionRepository.listForRole.mockResolvedValue([]);
  companyModuleService.isEnabled.mockResolvedValue(true);
  accountService.create.mockResolvedValue({ id: 9 });
  reportService.coverage.mockResolvedValue({ totals: {} });
});

describe("Role access on real routes", () => {
  it("refuses an employee adding a client by default", async () => {
    // Act
    const res = await send("post", "/accounts", USERS.employee, { name: "Dr. Rao" });

    // Assert
    expect(res.status).toBe(403);
    expect(permissionRepository.listForRole).toHaveBeenCalledWith(2, "EMPLOYEE");
    expect(accountService.create).not.toHaveBeenCalled();
  });

  it("lets an employee add a client when their company allows it", async () => {
    // Arrange
    stored({ moduleKey: "CLIENTS", actions: ["VIEW", "ADD"], scope: "OWN" });

    // Act
    const res = await send("post", "/accounts", USERS.employee, { name: "Dr. Rao" });

    // Assert
    expect(res.status).toBe(201);
    expect(accountService.create).toHaveBeenCalled();
  });

  it("refuses a manager the reports when their company takes them away", async () => {
    // Arrange
    stored({ moduleKey: "REPORTS", actions: [], scope: "TEAM" });

    // Act
    const res = await send("get", "/reports/coverage?month=2026-12", USERS.manager);

    // Assert
    expect(res.status).toBe(403);
    expect(reportService.coverage).not.toHaveBeenCalled();
  });

  it("never limits the Company Admin and never reads rows for them", async () => {
    // Act
    const res = await send("get", "/reports/coverage?month=2026-12", USERS.admin);

    // Assert
    expect(res.status).toBe(200);
    expect(permissionRepository.listForRole).not.toHaveBeenCalled();
  });

  it("keeps people management away from employees whatever is stored", async () => {
    // Arrange
    stored({ moduleKey: "PEOPLE", actions: ["VIEW", "ADD", "EDIT", "DELETE"], scope: "COMPANY" });

    // Act
    const res = await send("get", "/employees", USERS.employee);

    // Assert
    expect(res.status).toBe(403);
  });

  it("refuses a manager changing territory by default", async () => {
    // Act
    const res = await send("post", "/territory/branches", USERS.manager, { name: "Pune" });

    // Assert
    expect(res.status).toBe(403);
  });
});
