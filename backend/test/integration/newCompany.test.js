const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const { mockResponse } = require("../helpers/mockResponse");
const { USERS } = require("../helpers/apiHarness");
const mailService = require("../../src/services/mail.service");
const companyController = require("../../src/controllers/company.controller");
const team = require("../../src/services/team.service");
const setupService = require("../../src/services/companySetup.service");

let db;
let sendSpy;

function createRequest(body) {
  return {
    user: USERS.superAdmin, body, ip: "10.0.0.9", get: () => "new-company-test",
  };
}

beforeAll(async () => {
  db = await useTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

beforeEach(async () => {
  await seedBasics();
  sendSpy = jest.spyOn(mailService, "send").mockResolvedValue(true);
});

afterEach(() => {
  sendSpy.mockRestore();
});

describe("adding a company against PostgreSQL", () => {
  it("creates the company with its industry and invites its Company Admin", async () => {
    // Arrange
    const res = mockResponse();

    // Act
    await companyController.create(createRequest({
      name: "Medilife Pharma",
      industry: "PHARMA",
      admin: { firstName: "Meera", lastName: "Shah", email: "Meera@Medilife.test" },
    }), res);

    // Assert
    expect(res.status).toHaveBeenCalledWith(201);
    const body = res.json.mock.calls[0][0];
    expect(body.message).toBe("Company created with the industry setup. An invite to set a "
      + "password was sent to meera@medilife.test.");
    const { rows } = await db.query(
      `SELECT c.industry, u.email, r.code AS role, u.manager_id, u.invited_at IS NOT NULL AS invited
       FROM companies c JOIN users u ON u.company_id = c.id JOIN roles r ON r.id = u.role_id
       WHERE c.id = @id`,
      { id: body.id },
    );
    expect(rows).toEqual([{
      industry: "PHARMA",
      email: "meera@medilife.test",
      role: "ADMIN",
      manager_id: null,
      invited: true,
    }]);
    expect(sendSpy).toHaveBeenCalledWith(expect.objectContaining({ to: "meera@medilife.test" }));
  });

  it("creates nothing when the company code is taken", async () => {
    // Arrange
    const res = mockResponse();
    const before = (await db.query("SELECT count(*)::int AS n FROM companies")).rows[0].n;

    // Act
    await companyController.create(createRequest({
      name: "Copycat", key: "GLOBEX", admin: { firstName: "Cara", email: "cara@copycat.test" },
    }), res);

    // Assert
    expect(res.status).toHaveBeenCalledWith(409);
    expect((await db.query("SELECT count(*)::int AS n FROM companies")).rows[0].n).toBe(before);
  });

  it("lets the new Company Admin use an email another company already has", async () => {
    // Arrange: emails only have to be unique within one company.
    const res = mockResponse();

    // Act
    await companyController.create(createRequest({
      name: "Initech", admin: { firstName: "Eve", email: "eve@globex.test" },
    }), res);

    // Assert
    expect(res.status).toHaveBeenCalledWith(201);
    const { rows } = await db.query(
      "SELECT count(*)::int AS n FROM users WHERE email = 'eve@globex.test' AND NOT is_deleted",
    );
    expect(rows[0].n).toBe(2);
  });
});

describe("Reports to against PostgreSQL", () => {
  it("lets a manager report to the company admin and offers the right people", async () => {
    // Arrange: Globex has admin 10, manager 20 and employee 30 (reporting to 20).
    await setupService.saveFeatures(
      {
        companyId: 2, userId: 10, ip: "10.0.0.9", userAgent: "t",
      },
      { teamLevels: true },
    );

    // Act
    const toAdmin = await team.checkPlacement(2, "manager", 20, { managerId: 10 });
    const forManager = await team.reportsToOptions(2, "MANAGER", 20);
    const forEmployee = await team.reportsToOptions(2, "EMPLOYEE", 30);

    // Assert
    expect(toAdmin).toBeUndefined();
    expect(forManager.map((p) => [p.id, p.roleCode])).toEqual([[10, "ADMIN"]]);
    expect(forEmployee.map((p) => [p.id, p.roleCode])).toEqual([[20, "MANAGER"]]);
  });
});
