const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const { USERS } = require("../helpers/apiHarness");
const adminUsers = require("../../src/repositories/adminUser.repository");
const mailService = require("../../src/services/mail.service");
const authService = require("../../src/services/auth.service");
const peopleImport = require("../../src/services/peopleImport.service");
const inviteSending = require("../../src/services/inviteSending.service");

const CTX = Object.freeze({ ip: "10.0.0.8", userAgent: "import-test" });

let db;
let sendSpy;

const person = (row, firstName, email, role, managerEmail = "") => ({
  row, firstName, lastName: "Test", email, phone: "", role, managerEmail,
});

// Ravi is a new manager; Kiran reports to him in the same file; Neha to the seeded manager.
const FILE = [
  person(2, "Kiran", "kiran@globex.test", "Employee", "ravi@globex.test"),
  person(3, "Ravi", "ravi@globex.test", "manager"),
  person(4, "Neha", "neha@globex.test", "EMPLOYEE", "manager@globex.test"),
];

async function statusOf(email) {
  const rows = await adminUsers.list("employee", USERS.admin);
  const managers = await adminUsers.list("manager", USERS.admin);
  return [...rows, ...managers].find((r) => r.Email === email);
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

describe("people import against PostgreSQL", () => {
  it("checks every row before anything is saved", async () => {
    // Arrange
    const rows = [
      ...FILE,
      person(5, "Eve", "EVE@globex.test", "Employee"),
      person(6, "Copy", "kiran@globex.test", "Employee"),
      person(7, "Lost", "lost@globex.test", "Employee", "nobody@globex.test"),
      person(8, "Demo", "demo@example.com", "Employee"),
      person(9, "", "noname@globex.test", "Employee"),
      person(10, "Odd", "odd@globex.test", "Boss"),
    ];

    // Act
    const { rows: results, summary } = await peopleImport.check(USERS.admin, { rows });

    // Assert
    expect(results.map((r) => r.problem)).toEqual([
      null,
      null,
      null,
      "This email is already used in this company.",
      "Same email as row 2.",
      "Manager email not found.",
      "Example row from the template: delete it.",
      "First name is missing.",
      'Role must be "Manager" or "Employee".',
    ]);
    expect(summary).toEqual({
      total: 9, ready: 3, problems: 6, managers: 1, employees: 2,
    });
    const { rows: users } = await db.query("SELECT count(*)::int AS n FROM users");
    expect(users[0].n).toBe(5);
  });

  it("imports invites as 'Not sent yet', then sends them in a batch", async () => {
    // Act
    const { results } = await peopleImport.importBatch(USERS.admin, {
      access: "INVITE", rows: FILE,
    }, CTX);
    const before = await statusOf("kiran@globex.test");
    const sending = await inviteSending.sendPending(USERS.admin, CTX);

    // Assert
    expect(results.every((r) => r.id)).toBe(true);
    expect(before).toMatchObject({ InviteStatus: "NotSent", ManagerName: "Ravi Test" });
    expect(sending).toMatchObject({ sent: 3, failed: 0, notSent: 0 });
    expect(sendSpy).toHaveBeenCalledTimes(3);
    expect((await statusOf("ravi@globex.test")).InviteStatus).toBe("Invited");
    expect((await statusOf("neha@globex.test")).ManagerName).toBe("Max Manager");
  });

  it("keeps a person 'Not sent yet' when their email fails", async () => {
    // Arrange
    await peopleImport.importBatch(USERS.admin, { access: "INVITE", rows: [FILE[1]] }, CTX);
    sendSpy.mockResolvedValue(false);

    // Act
    const sending = await inviteSending.sendPending(USERS.admin, CTX);

    // Assert
    expect(sending).toMatchObject({ sent: 0, failed: 1, notSent: 1 });
    expect((await statusOf("ravi@globex.test")).InviteStatus).toBe("NotSent");
  });

  it("stops at the daily email limit", async () => {
    // Arrange
    await peopleImport.importBatch(USERS.admin, { access: "INVITE", rows: [FILE[1]] }, CTX);
    await db.query(`INSERT INTO password_reset_codes (user_id, purpose, code_hash, expires_at)
      SELECT 30, 'RESET', 'x' || g, now() FROM generate_series(1, 450) g`);

    // Act
    const sending = await inviteSending.sendPending(USERS.admin, CTX);

    // Assert
    expect(sending).toMatchObject({
      sent: 0, failed: 0, notSent: 1, quotaLeft: 0,
    });
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it("gives temporary passwords once; the person must replace theirs", async () => {
    // Act
    const { results } = await peopleImport.importBatch(USERS.admin, {
      access: "PASSWORDS", rows: [FILE[1]],
    }, CTX);
    const { password } = results[0];
    const session = await authService.login({
      companyCode: "globex", login: "ravi@globex.test", password, ...CTX,
    });

    // Assert
    expect(password).toMatch(/^[A-Za-z]+-[A-Za-z]+-\d{4}$/);
    expect(session.user.mustChangePassword).toBe(true);
    expect(await statusOf("ravi@globex.test")).toMatchObject({
      InviteStatus: null, MustChangePassword: true,
    });
    expect(sendSpy).not.toHaveBeenCalled();
    const { rows } = await db.query(
      "SELECT count(*)::int AS n FROM audit_logs WHERE new_value::text LIKE @like",
      { like: `%${password}%` },
    );
    expect(rows[0].n).toBe(0);
  });

  it("lets only admins import", async () => {
    // Act / Assert
    await expect(peopleImport.check(USERS.manager, { rows: FILE }))
      .rejects.toMatchObject({ status: 403 });
    await expect(inviteSending.sendPending(USERS.manager, CTX))
      .rejects.toMatchObject({ status: 403 });
  });
});
