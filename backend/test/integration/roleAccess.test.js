const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const { USERS } = require("../helpers/apiHarness");
const { loadAccess } = require("../../src/middleware/loadAccess");
const { can, scopeOf } = require("../../src/services/access");
const permissions = require("../../src/services/permission.service");
const activityService = require("../../src/services/activity.service");

// test/setupMocks.js is not loaded here: the real permission repository talks to PostgreSQL.
const CTX = {
  companyId: 2, userId: 1, ip: "10.0.0.9", userAgent: "role-access-test",
};

const PAGE = Object.freeze({ page: 1, pageSize: 50 });

let db;

async function accessOf(user) {
  const req = { user };
  await loadAccess(req, {}, () => {});
  return req.user;
}

async function refs(suffix) {
  const account = await db.query(
    "INSERT INTO accounts (company_id, name) VALUES (2, 'Dr. Rao') RETURNING id",
  );
  const type = await db.query(
    "INSERT INTO activity_types (company_id, name, code) VALUES (2, @name, @name) RETURNING id",
    { name: `CALL_${suffix}` },
  );
  return { accountId: account.rows[0].id, typeId: type.rows[0].id };
}

async function addActivity(assignedTo) {
  const { rows } = await db.query(`
    INSERT INTO activities (company_id, account_id, activity_type_id, assigned_to, title,
      status, priority, assigned_by, created_by)
    VALUES (2, @accountId, @typeId, @assignedTo, 'Visit', 'Pending', 'Medium', 10, 10)
    RETURNING id`, { ...(await refs(assignedTo)), assignedTo });
  return rows[0].id;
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

describe("Role access against PostgreSQL", () => {
  it("gives everyone the defaults until the company changes them", async () => {
    // Act
    const manager = await accessOf(USERS.manager);
    const employee = await accessOf(USERS.employee);

    // Assert
    expect(scopeOf(manager, "CLIENTS")).toBe("TEAM");
    expect(can(employee, "CLIENTS", "ADD")).toBe(false);
    expect((await permissions.getGrid(2, "EMPLOYEE")).modules.every((m) => !m.changed)).toBe(true);
  });

  it("saves a change, applies it on the next request and keeps its history", async () => {
    // Act
    await permissions.saveGrid(CTX, "EMPLOYEE", [
      { key: "CLIENTS", actions: ["VIEW", "ADD"], scope: "COMPANY" },
      { key: "VISITS", actions: ["VIEW"], scope: "OWN" },
    ]);
    await permissions.saveGrid(CTX, "EMPLOYEE", [
      { key: "CLIENTS", actions: ["VIEW", "ADD", "EDIT"], scope: "COMPANY" },
    ]);
    const employee = await accessOf(USERS.employee);
    const otherCompany = await accessOf({ ...USERS.employee, id: 40, companyId: 1 });

    // Assert
    expect(can(employee, "CLIENTS", "EDIT")).toBe(true);
    expect(scopeOf(employee, "CLIENTS")).toBe("COMPANY");
    expect(can(otherCompany, "CLIENTS", "ADD")).toBe(false);
    const stored = await db.query("SELECT module_key FROM role_permissions WHERE company_id = 2");
    expect(stored.rows).toEqual([{ module_key: "CLIENTS" }]);
    const history = await db.query("SELECT actions FROM role_permissions_history");
    expect(history.rows).toEqual([{ actions: ["VIEW", "ADD"] }]);
    const audit = await permissions.history(2);
    expect(audit.items[0]).toMatchObject({ eventType: "PERMISSION_CHANGED" });
  });

  it("limits whose visits a manager sees by their access", async () => {
    // Arrange: an activity for the employee in the manager's team and one for the admin.
    const mine = await addActivity(30);
    const notTeam = await addActivity(10);

    // Act
    const team = await activityService.listActivities(await accessOf(USERS.manager), PAGE);
    await permissions.saveGrid(CTX, "MANAGER", [
      { key: "VISITS", actions: ["VIEW"], scope: "COMPANY" },
    ]);
    const company = await activityService.listActivities(await accessOf(USERS.manager), PAGE);

    // Assert
    expect(team.items.map((a) => a.id)).toEqual([mine]);
    expect(company.items.map((a) => a.id).sort()).toEqual([mine, notTeam].sort());
  });

  it("resets a role and copies another company's access", async () => {
    // Arrange
    await permissions.saveGrid({ ...CTX, companyId: 1 }, "MANAGER", [
      { key: "REPORTS", actions: [], scope: "TEAM" },
    ]);
    await permissions.saveGrid(CTX, "EMPLOYEE", [{ key: "CLIENTS", actions: [], scope: "OWN" }]);

    // Act
    await permissions.copyFrom(CTX, 1);
    const manager = await accessOf(USERS.manager);
    const employee = await accessOf(USERS.employee);
    await permissions.resetRole(CTX, "MANAGER");
    const afterReset = await accessOf(USERS.manager);

    // Assert
    expect(can(manager, "REPORTS", "VIEW")).toBe(false);
    expect(can(employee, "CLIENTS", "VIEW")).toBe(true);
    expect(can(afterReset, "REPORTS", "VIEW")).toBe(true);
  });

  it("refuses an action the database does not know", async () => {
    // Act / Assert
    await expect(db.query(`INSERT INTO role_permissions (company_id, role_code, module_key,
      actions, scope) VALUES (2, 'MANAGER', 'CLIENTS', '{FLY}', 'TEAM')`))
      .rejects.toMatchObject({ code: "23514" });
  });
});
