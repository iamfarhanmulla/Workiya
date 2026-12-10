const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const setupService = require("../../src/services/companySetup.service");
const designationService = require("../../src/services/designation.service");
const territory = require("../../src/services/territory.service");
const team = require("../../src/services/team.service");
const adminUsers = require("../../src/repositories/adminUser.repository");
const { USERS } = require("../helpers/apiHarness");
const peopleImport = require("../../src/services/peopleImport.service");

const CTX = Object.freeze({
  companyId: 2, userId: 10, ip: "10.0.0.9", userAgent: "team-test",
});

let db;
let level;

async function addManager(id, managerId, designationId) {
  await db.query(
    `INSERT INTO users (id, company_id, role_id, manager_id, designation_id, username,
       first_name, last_name, display_name, email, password_hash)
     VALUES (@id, 2, 4, @managerId, @designationId, @username, 'M', @last, @username, @email,
       'x')`,
    {
      id, managerId, designationId, username: `m${id}`, last: `${id}`, email: `m${id}@globex.test`,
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
  await setupService.applyIndustry(CTX, { industry: "PHARMA" });
  const list = await designationService.list(2);
  level = Object.fromEntries(list.map((d) => [d.name, d.id]));
});

describe("team structure against PostgreSQL", () => {
  it("allows managers above managers and lists the tree", async () => {
    // Arrange: RSM 21 -> ASM 22 -> TBM 30
    await addManager(21, null, level.RSM);
    await addManager(22, 21, level.ASM);
    await db.query("UPDATE users SET manager_id = 22, designation_id = @d WHERE id = 30", {
      d: level.TBM,
    });

    // Act
    const tree = await team.tree(2);
    const asm = await adminUsers.findById("manager", USERS.admin, 22);

    // Assert
    expect(tree.find((p) => p.id === 30)).toMatchObject({ managerId: 22, designationName: "TBM" });
    expect(tree.find((p) => p.id === 22)).toMatchObject({ managerId: 21, designationLevel: 4 });
    expect(asm).toMatchObject({ ManagerId: 21, DesignationName: "ASM", Areas: [] });
  });

  it.each([
    ["a loop", "manager", 21, { managerId: 22 }, /loop/],
    ["reporting to themselves", "manager", 21, { managerId: 21 }, /themselves/],
    ["an employee designation on a manager", "manager", 21, { designationId: "TBM" }, /employee/],
    ["a boss lower down", "employee", 30, { managerId: 22, designationId: "RSM" }, /manager desig/],
    ["reporting to an employee", "employee", 30, { managerId: 30 }, /themselves/],
    ["a higher title under a lower one", "manager", null, { managerId: 22, designationId: "RSM" },
      /higher up/],
  ])("refuses %s", async (_label, kind, personId, given, message) => {
    // Arrange: RSM 21 -> ASM 22
    await addManager(21, null, level.RSM);
    await addManager(22, 21, level.ASM);
    const placement = {
      ...given,
      designationId: given.designationId ? level[given.designationId] : undefined,
    };

    // Act / Assert
    await expect(team.checkPlacement(2, kind, personId, placement))
      .rejects.toThrow(message);
  });

  it("imports people with designation, HQ and managers above managers", async () => {
    // Arrange
    await territory.createBranch(CTX, { name: "Nashik 1" });
    const person = (row, email, role, designation, managerEmail, hq = "Nashik 1") => ({
      row, firstName: "P", lastName: String(row), email, role, designation, managerEmail, hq,
    });
    const rows = [
      person(2, "tbm@globex.test", "Employee", "TBM", "asm@globex.test"),
      person(3, "asm@globex.test", "Manager", "ASM", "rsm@globex.test"),
      person(4, "rsm@globex.test", "Manager", "RSM", ""),
      person(5, "bad@globex.test", "Employee", "RSM", ""),
      person(6, "nohq@globex.test", "Employee", "TBM", "", "Pune"),
    ];

    // Act
    const { results } = await peopleImport.importBatch(USERS.admin, {
      rows, access: "INVITE",
    }, { ip: CTX.ip, userAgent: CTX.userAgent });
    const tree = await team.tree(2);
    const byEmail = (email) => tree.find((p) => p.email === email);

    // Assert
    expect(results.filter((r) => r.problem)).toEqual([
      { row: 5, problem: "RSM is a manager designation." },
      { row: 6, problem: "HQ not found. Add it in Territory first." },
    ]);
    expect(byEmail("asm@globex.test").managerId).toBe(byEmail("rsm@globex.test").id);
    expect(byEmail("tbm@globex.test")).toMatchObject({
      managerId: byEmail("asm@globex.test").id, designationName: "TBM", branchName: "Nashik 1",
    });
  });

  it("gives a person their areas' clients and hands everything to a replacement", async () => {
    // Arrange
    await setupService.saveFeatures(CTX, { territory: true });
    const hq = await territory.createBranch(CTX, { name: "Nashik 1" });
    const { area } = await territory.createArea(CTX, { branchId: hq.id, name: "Ozar" });
    const { rows } = await db.query(
      "INSERT INTO accounts (company_id, name, area_id) VALUES (2, 'Dr. A', @a) RETURNING id",
      { a: area.id },
    );
    await addManager(23, null, level.ASM);

    // Act
    const sync = await team.saveAreas(CTX, 30, [area.id]);
    const moved = await team.takeOver(CTX, { fromUserId: 30, toUserId: 23 });
    const holders = await db.query(
      `SELECT user_id FROM account_assignments
       WHERE account_id = @id AND NOT is_deleted ORDER BY user_id`,
      { id: rows[0].id },
    );

    // Assert
    expect(sync).toEqual({ added: 1, removed: 0 });
    expect(moved).toMatchObject({ areas: 1 });
    expect(holders.rows.map((r) => r.user_id)).toEqual([23]);
  });
});
