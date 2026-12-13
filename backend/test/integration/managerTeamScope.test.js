const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const adminUsers = require("../../src/repositories/adminUser.repository");
const activityService = require("../../src/services/activity.service");
const accountService = require("../../src/services/account.service");
const assignmentService = require("../../src/services/accountAssignment.service");
const team = require("../../src/services/team.service");
const { USERS } = require("../helpers/apiHarness");

const { EMPLOYEE } = adminUsers.KINDS;
// Globex (company 2): manager 20 -> employee 30 and sub-manager 22 -> employee 32.
// Another team: manager 21 -> employee 31.
const OTHER_MANAGER = { ...USERS.manager, id: 21 };
const CTX = { ip: "10.0.0.7", userAgent: "team-scope-test" };

let db;
let typeId;
let clinicId;

async function addUser(id, roleId, managerId) {
  await db.query(
    `INSERT INTO users (id, company_id, role_id, manager_id, username, first_name, last_name,
       display_name, email, password_hash)
     VALUES (@id, 2, @roleId, @managerId, @username, 'P', @last, @username, @email, 'x')`,
    {
      id, roleId, managerId, username: `p${id}`, last: `${id}`, email: `p${id}@globex.test`,
    },
  );
}

async function addAccount(name, createdBy = null) {
  const { rows } = await db.query(
    `INSERT INTO accounts (company_id, name, created_by) VALUES (2, @name, @createdBy)
     RETURNING id`,
    { name, createdBy },
  );
  return rows[0].id;
}

async function assign(accountId, userId) {
  await db.query(
    `INSERT INTO account_assignments (company_id, account_id, user_id, source)
     VALUES (2, @accountId, @userId, 'MANUAL')`,
    { accountId, userId },
  );
}

async function addActivity(assignedTo, title) {
  await db.query(
    `INSERT INTO activities (company_id, activity_type_id, account_id, assigned_to,
       assigned_by, title)
     VALUES (2, @typeId, @clinicId, @assignedTo, 10, @title)`,
    {
      typeId, clinicId, assignedTo, title,
    },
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
  await addUser(21, 4, null);
  await addUser(22, 4, 20);
  await addUser(31, 3, 21);
  await addUser(32, 3, 22);
  const { rows } = await db.query(
    `INSERT INTO activity_types (company_id, code, name, requires_check_in)
     VALUES (2, 'VISIT', 'Visit', false) RETURNING id`,
  );
  typeId = rows[0].id;
  clinicId = await addAccount("City Clinic");
});

describe("a manager sees only their team (PostgreSQL)", () => {
  it("lists only the employees below them, at any depth", async () => {
    // Act
    const mine = await adminUsers.list(EMPLOYEE, USERS.manager);
    const theirs = await adminUsers.list(EMPLOYEE, OTHER_MANAGER);
    const all = await adminUsers.list(EMPLOYEE, USERS.admin);
    const tree = await team.tree(2, USERS.manager.id);

    // Assert
    expect(mine.map((r) => r.Id).sort()).toEqual([30, 32]);
    expect(theirs.map((r) => r.Id)).toEqual([31]);
    expect(all.map((r) => r.Id).sort()).toEqual([30, 31, 32]);
    expect(tree.map((p) => p.id).sort()).toEqual([20, 22, 30, 32]);
  });

  it("lists only their own and their team's activities, and hides others by id", async () => {
    // Arrange
    await addActivity(30, "Team visit");
    await addActivity(32, "Sub-team visit");
    await addActivity(31, "Other team visit");
    await addActivity(20, "Own visit");
    const others = await activityService.listActivities(
      OTHER_MANAGER,
      { page: 1, pageSize: 50 },
    );

    // Act
    const page = await activityService.listActivities(USERS.manager, { page: 1, pageSize: 50 });
    const outside = activityService.getActivity(USERS.manager, others.items[0].id);

    // Assert
    expect(page.items.map((a) => a.title).sort())
      .toEqual(["Own visit", "Sub-team visit", "Team visit"]);
    expect(others.items.map((a) => a.title)).toEqual(["Other team visit"]);
    await expect(outside).rejects.toMatchObject({ status: 404 });
  });

  it("refuses to assign work to someone outside the team", async () => {
    // Act
    const run = activityService.createActivity(
      { user: USERS.manager, ...CTX },
      {
        activityTypeId: typeId, accountId: clinicId, assignedTo: 31, title: "Not mine",
      },
    );

    // Assert
    await expect(run).rejects.toMatchObject({ status: 400 });
  });

  it("shows clients of the team or added by the team, not other or unassigned ones", async () => {
    // Arrange
    const teamClient = await addAccount("Dr. Team");
    await assign(teamClient, 32);
    const added = await addAccount("Dr. Added", 30);
    const otherClient = await addAccount("Dr. Other");
    await assign(otherClient, 31);
    await addAccount("Dr. Nobody");

    // Act
    const page = await accountService.list(USERS.manager, { page: 1, pageSize: 50 });
    const admin = await accountService.list(USERS.admin, { page: 1, pageSize: 50 });
    const outside = accountService.getById(USERS.manager, otherClient);

    // Assert
    expect(page.items.map((a) => a.id).sort()).toEqual([teamClient, added].sort());
    expect(admin.items).toHaveLength(5);
    await expect(outside).rejects.toMatchObject({ status: 404 });
  });

  it("keeps another team's rep on a shared client when a manager saves", async () => {
    // Arrange: a doctor shared by both teams.
    const shared = await addAccount("Dr. Shared");
    await assign(shared, 30);
    await assign(shared, 31);

    // Act
    const reps = await assignmentService.replace(
      USERS.manager,
      shared,
      [{ userId: 32, visitsPerMonth: null }],
      CTX,
    );
    const refused = assignmentService.replace(
      USERS.manager,
      shared,
      [{ userId: 31, visitsPerMonth: null }],
      CTX,
    );

    // Assert
    expect(reps.map((r) => r.userId).sort()).toEqual([31, 32]);
    await expect(refused).rejects.toMatchObject({ status: 400 });
  });
});
