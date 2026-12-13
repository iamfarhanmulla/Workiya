const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const { mockResponse } = require("../helpers/mockResponse");
const { USERS } = require("../helpers/apiHarness");
const companyController = require("../../src/controllers/company.controller");
const platformOverview = require("../../src/services/platformOverview.service");

let db;

async function companyList() {
  const res = mockResponse();
  await companyController.getAll({ user: USERS.superAdmin }, res);
  return res.json.mock.calls[0][0].data;
}

async function addVisit(completedAt) {
  const account = await db.query(
    "INSERT INTO accounts (company_id, name) VALUES (2, 'Dr. Rao') RETURNING id",
  );
  const type = await db.query(
    "INSERT INTO activity_types (company_id, name, code) VALUES (2, @code, @code) RETURNING id",
    { code: `T${Math.random().toString(36).slice(2, 8)}` },
  );
  await db.query(
    `
    INSERT INTO activities (company_id, account_id, activity_type_id, assigned_to, assigned_by,
      title, status, completed_at)
    VALUES (2, @accountId, @typeId, 30, 10, 'Visit', 'Completed', @completedAt)`,
    { accountId: account.rows[0].id, typeId: type.rows[0].id, completedAt },
  );
}

beforeAll(async () => {
  db = await useTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

beforeEach(async () => {
  await seedBasics();
});

describe("Super Admin dashboard against PostgreSQL", () => {
  it("lists companies with their plan limit, people, admin state and attention", async () => {
    // Arrange: Acme (1) gets an admin whose only invite lapsed; Globex (2) has a working admin.
    await db.query(
      "UPDATE companies SET plan = 'STARTUP', created_at = now() - interval '30 days'",
    );
    await db.query("UPDATE users SET last_login_at = now() - interval '1 day' WHERE id = 20");
    const { rows } = await db.query(`
      INSERT INTO users (company_id, role_id, username, first_name, last_name, display_name, email,
        password_hash, invited_at)
      VALUES (1, 2, 'newadmin', 'New', 'Admin', 'New Admin', 'new@acme.test', 'x', now())
      RETURNING id`);
    await db.query(`
      INSERT INTO password_reset_codes (user_id, company_id, purpose, code_hash, expires_at)
      VALUES (@id, 1, 'INVITE', 'h', now() - interval '1 day')`, { id: rows[0].id });

    // Act
    const list = await companyList();

    // Assert
    const acme = list.find((c) => c.Id === 1);
    const globex = list.find((c) => c.Id === 2);
    expect(globex).toMatchObject({
      PlanName: "Startup",
      UserLimit: 50,
      SeatCount: 3,
      AdminState: "ACTIVE",
      Health: "ACTIVE",
      Attention: [],
    });
    expect(acme).toMatchObject({ AdminState: "EXPIRED", AdminUserId: rows[0].id, SeatCount: 2 });
    expect(acme.Attention.map((a) => a.type)).toEqual(["INVITE_EXPIRED", "QUIET"]);
    expect(globex.Modules).toEqual(expect.arrayContaining(["REPORTS"]));
  });

  it("counts people without the Super Admin, invites, and visits per week", async () => {
    // Arrange
    await db.query("UPDATE users SET last_login_at = now() WHERE id IN (10, 20)");
    await db.query("UPDATE users SET invited_at = now() WHERE id = 30");
    await addVisit(new Date());
    await addVisit(new Date(Date.now() - 8 * 24 * 60 * 60 * 1000));

    // Act
    const { totals, weekly } = await platformOverview.overview();

    // Assert
    expect(totals).toMatchObject({
      activeCompanies: 2, users: 4, activeUsers: 2, pendingInvites: 1, expiredInvites: 1,
    });
    expect(weekly).toHaveLength(8);
    expect(weekly[7].visits).toBe(1);
    expect(weekly.reduce((sum, w) => sum + w.visits, 0)).toBe(2);
    expect(weekly[7].label).toMatch(/^W\d{2}$/);
  });
});
