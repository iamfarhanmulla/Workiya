const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const { mockResponse } = require("../helpers/mockResponse");
const { USERS } = require("../helpers/apiHarness");
const mailService = require("../../src/services/mail.service");
const inviteService = require("../../src/services/invite.service");
const peopleImport = require("../../src/services/peopleImport.service");
const employeeController = require("../../src/controllers/employee.controller");
const companyPage = require("../../src/services/companyPage.service");

const CTX = Object.freeze({ ip: "10.0.0.8", userAgent: "company-page-test" });

let db;
let sendSpy;

const newPerson = (n) => ({
  role: "EMPLOYEE", email: `new${n}@globex.test`, firstName: `New${n}`, managerId: 20,
});

async function setStatus(id, isActive) {
  const res = mockResponse();
  await employeeController.toggleStatus({
    user: USERS.admin,
    params: { id: String(id) },
    body: { isActive },
    ip: "10.0.0.8",
    get: () => "",
  }, res);
  return res;
}

beforeAll(async () => {
  db = await useTestDb();
  // A plan with room for three people; Globex (admin 10, manager 20, employee 30) fills it.
  await db.query(`INSERT INTO plans (code, name, user_limit, sort_order)
    VALUES ('TINY_TEST', 'Tiny', 3, 99) ON CONFLICT (code) DO NOTHING`);
});

afterAll(async () => {
  await db.query("UPDATE companies SET plan = 'STARTUP' WHERE plan = 'TINY_TEST'");
  await db.query("DELETE FROM plans WHERE code = 'TINY_TEST'");
  await closeTestDb();
});

beforeEach(async () => {
  await seedBasics();
  await db.query("UPDATE companies SET plan = 'TINY_TEST' WHERE id = 2");
  sendSpy = jest.spyOn(mailService, "send").mockResolvedValue(true);
});

afterEach(() => {
  sendSpy.mockRestore();
});

describe("the plan's user limit against PostgreSQL", () => {
  it("refuses an invite once the company is full", async () => {
    // Act
    const refused = inviteService.invite(USERS.admin, newPerson(1), CTX);

    // Assert
    await expect(refused).rejects.toMatchObject({
      status: 409,
      errorCode: "PLAN_LIMIT_REACHED",
      message: "Globex is at its Tiny plan's limit of 3 users. Change the plan to add someone.",
    });
  });

  it("frees a place when someone is switched off, and refuses switching them back on", async () => {
    // Arrange
    await setStatus(30, false);
    await inviteService.invite(USERS.admin, newPerson(2), CTX);

    // Act
    const res = await setStatus(30, true);

    // Assert
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json.mock.calls[0][0]).toMatchObject({ errorCode: "PLAN_LIMIT_REACHED" });
    const { rows } = await db.query("SELECT is_active FROM users WHERE id = 30");
    expect(rows[0].is_active).toBe(false);
  });

  it("refuses an import bigger than the room left and saves nobody", async () => {
    // Arrange
    await setStatus(30, false);
    const rows = [1, 2].map((n) => ({
      row: n + 1,
      firstName: `Imp${n}`,
      lastName: "Test",
      email: `imp${n}@globex.test`,
      phone: "",
      role: "Employee",
      managerEmail: "manager@globex.test",
    }));

    // Act
    const refused = peopleImport.importBatch(USERS.admin, { access: "INVITE", rows }, CTX);

    // Assert
    await expect(refused).rejects.toMatchObject({ errorCode: "PLAN_LIMIT_REACHED" });
    const saved = await db.query("SELECT count(*)::int AS n FROM users WHERE email LIKE 'imp%'");
    expect(saved.rows[0].n).toBe(0);
  });
});

describe("the company page against PostgreSQL", () => {
  it("shows the company's numbers, places and checklist", async () => {
    // Arrange
    await db.query("INSERT INTO accounts (company_id, name) VALUES (2, 'Dr. Rao')");

    // Act
    const page = await companyPage.overview(2);

    // Assert
    expect(page.company).toMatchObject({ Name: "Globex", PlanName: "Tiny", Health: "ACTIVE" });
    expect(page.stats).toMatchObject({ people: 3, clients: 1, visitsThisMonth: 0 });
    expect(page.roles).toEqual({ admins: 1, managers: 1, employees: 1 });
    expect(page.seats).toEqual({ used: 3, limit: 3, left: 0 });
    expect(page.checklist.map((s) => [s.key, s.done])).toEqual([
      ["ADMIN_JOINED", true], ["INDUSTRY_SET", false], ["PEOPLE_ADDED", true],
      ["CLIENTS_ADDED", true], ["FIRST_VISIT", false],
    ]);
  });
});
