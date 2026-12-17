jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/adminUser.repository");
jest.mock("../repositories/invite.repository");
jest.mock("../repositories/peopleImport.repository");
jest.mock("./password.service");
jest.mock("./audit.service");

const db = require("../config/db");
const adminUsers = require("../repositories/adminUser.repository");
const inviteRepository = require("../repositories/invite.repository");
const importRepository = require("../repositories/peopleImport.repository");
const passwordService = require("./password.service");
const auditService = require("./audit.service");
const service = require("./peopleImport.service");
const { USERS } = require("../../test/helpers/apiHarness");

const REQUEST = { ip: "10.0.0.1", userAgent: "jest" };

function person(row, email, role, extra = {}) {
  return {
    row, firstName: `P${row}`, lastName: "", email, role, ...extra,
  };
}

let nextId;

beforeEach(() => {
  nextId = 41;
  [adminUsers, inviteRepository, importRepository].forEach((repo) => {
    Object.values(repo).filter(jest.isMockFunction).forEach((fn) => fn.mockReset());
  });
  importRepository.existingIdentities.mockResolvedValue({
    emails: new Set(["taken@globex.test"]), usernames: new Set(["uname@globex.test"]),
  });
  importRepository.managersByEmail.mockResolvedValue(new Map([["boss@globex.test", 20]]));
  importRepository.placeLookups.mockResolvedValue({
    designations: new Map([
      ["asm", { id: 8, access: "MANAGER" }],
      ["tbm", { id: 9, access: "EMPLOYEE" }],
    ]),
    branches: new Map([["nashik 1", 3]]),
  });
  adminUsers.roleIdByCode.mockImplementation(async (code) => (code === "MANAGER" ? 4 : 3));
  passwordService.hashPassword.mockImplementation(async (plain) => ({
    passwordHash: `hash:${plain.length}`,
  }));
  inviteRepository.insertPerson.mockImplementation(async () => {
    nextId += 1;
    return nextId - 1;
  });
});

describe("peopleImport.service who may import", () => {
  it.each([
    ["a MANAGER", USERS.manager, {}, 403],
    ["an ADMIN naming another company", USERS.admin, { companyId: 3 }, 403],
    ["a SUPER_ADMIN without a company", USERS.superAdmin, {}, 400],
  ])("refuses %s", async (_label, actor, extra, status) => {
    // Arrange
    const body = { ...extra, rows: [person(2, "a@globex.test", "Employee")] };

    // Act / Assert
    await expect(service.check(actor, body)).rejects.toMatchObject({ status });
    expect(importRepository.existingIdentities).not.toHaveBeenCalled();
  });
});

describe("peopleImport.service check", () => {
  it("checks every row against the company's people, designations and HQs", async () => {
    // Arrange
    const rows = [
      person(2, "Rep@Globex.test", "employee", {
        managerEmail: "BOSS@globex.test", designation: "TBM", hq: "Nashik 1",
      }),
      person(3, "taken@globex.test", "Employee"),
      person(4, "x@globex.test", "Manager", { designation: "TBM" }),
      person(5, "Uname@globex.test", "Employee"),
    ];

    // Act
    const result = await service.check(USERS.superAdmin, { companyId: 2, rows });

    // Assert
    expect(importRepository.existingIdentities).toHaveBeenCalledWith(
      2,
      ["rep@globex.test", "taken@globex.test", "x@globex.test", "uname@globex.test"],
    );
    expect(importRepository.managersByEmail).toHaveBeenCalledWith(2, ["boss@globex.test"]);
    expect(importRepository.placeLookups).toHaveBeenCalledWith(2);
    expect(result.rows).toEqual([
      {
        row: 2, status: "ready", problem: null, role: "EMPLOYEE",
      },
      {
        row: 3,
        status: "problem",
        problem: "This email is already used in this company.",
        role: "EMPLOYEE",
      },
      {
        row: 4, status: "problem", problem: "TBM is an employee designation.", role: "MANAGER",
      },
      {
        row: 5,
        status: "problem",
        problem: "This username is already used in this company.",
        role: "EMPLOYEE",
      },
    ]);
    expect(result.summary).toEqual({
      total: 4, ready: 1, problems: 3, managers: 0, employees: 1,
    });
  });
});

describe("peopleImport.service importBatch", () => {
  it("inserts managers before the people who report to them", async () => {
    // Arrange
    const rows = [
      person(2, "tbm@globex.test", "Employee", {
        managerEmail: "asm@globex.test", designation: "TBM", hq: "nashik 1",
      }),
      person(3, "asm@globex.test", "Manager", {
        managerEmail: "rsm@globex.test", designation: "ASM",
      }),
      person(4, "rsm@globex.test", "Manager", { managerEmail: "boss@globex.test" }),
    ];

    // Act
    const { results } = await service.importBatch(USERS.admin, {
      rows, access: "INVITE",
    }, REQUEST);

    // Assert
    const inserted = inviteRepository.insertPerson.mock.calls.map(([, user]) => user);
    expect(inserted.map((u) => u.email))
      .toEqual(["rsm@globex.test", "asm@globex.test", "tbm@globex.test"]);
    expect(inserted.map((u) => u.managerId)).toEqual([20, 41, 42]);
    expect(inserted[2]).toMatchObject({
      companyId: 2, roleId: 3, designationId: 9, branchId: 3, createdBy: 10, firstName: "P2",
    });
    expect(inserted[0]).toMatchObject({ roleId: 4, designationId: null, branchId: null });
    expect(results).toEqual([
      { row: 2, id: 43, password: null },
      { row: 3, id: 42, password: null },
      { row: 4, id: 41, password: null },
    ]);
  });

  it("invites with one unusable password hash and no forced change", async () => {
    // Arrange
    const rows = [person(2, "a@globex.test", "Employee"), person(3, "b@globex.test", "Employee")];

    // Act
    await service.importBatch(USERS.admin, { rows, access: "INVITE" }, REQUEST);

    // Assert
    expect(passwordService.hashPassword).toHaveBeenCalledTimes(1);
    expect(passwordService.hashPassword.mock.calls[0][0]).toMatch(/^[0-9a-f]{64}$/);
    const [executor, user, options] = inviteRepository.insertPerson.mock.calls[0];
    expect(executor).toBe(db);
    expect(user.passwordHash).toBe("hash:64");
    expect(options).toEqual({ invited: true, mustChangePassword: false });
  });

  it("hands out a temporary password per person, returned once", async () => {
    // Arrange
    const rows = [person(2, "a@globex.test", "Employee"), person(3, "b@globex.test", "Manager")];

    // Act
    const { results } = await service.importBatch(USERS.admin, {
      rows, access: "PASSWORDS",
    }, REQUEST);

    // Assert
    expect(passwordService.hashPassword).toHaveBeenCalledTimes(2);
    results.forEach((r) => expect(r.password).toMatch(/^[A-Za-z]+-[A-Za-z]+-\d{4}$/));
    expect(inviteRepository.insertPerson.mock.calls[0][2])
      .toEqual({ invited: false, mustChangePassword: true });
    const stored = inviteRepository.insertPerson.mock.calls.map(([, user]) => user.passwordHash);
    expect(stored).not.toContain(results[0].password);
  });

  it("refuses managers who report to each other in a loop", async () => {
    // Arrange
    const rows = [
      person(2, "a@globex.test", "Manager", { managerEmail: "b@globex.test" }),
      person(3, "b@globex.test", "Manager", { managerEmail: "a@globex.test" }),
    ];

    // Act
    const { results } = await service.importBatch(USERS.admin, {
      rows, access: "INVITE",
    }, REQUEST);

    // Assert
    expect(inviteRepository.insertPerson).not.toHaveBeenCalled();
    expect(results.map((r) => r.problem)).toEqual([
      "Managers in this file report to each other in a loop.",
      "Managers in this file report to each other in a loop.",
    ]);
  });

  it("reports rows with problems and rows taken meanwhile, in row order", async () => {
    // Arrange
    inviteRepository.insertPerson
      .mockRejectedValueOnce(Object.assign(new Error("duplicate"), { code: "23505" }))
      .mockRejectedValueOnce(Object.assign(new Error("duplicate"), {
        code: "23505", constraint: "ux_users_company_username_ci",
      }));
    const rows = [
      person(2, "a@globex.test", "Employee"),
      person(3, "taken@globex.test", "Employee"),
      person(4, "b@globex.test", "Employee"),
      person(5, "c@globex.test", "Employee"),
    ];

    // Act
    const { results } = await service.importBatch(USERS.admin, {
      rows, access: "INVITE",
    }, REQUEST);

    // Assert
    expect(results).toEqual([
      { row: 2, problem: "This email is already used in this company." },
      { row: 3, problem: "This email is already used in this company." },
      { row: 4, problem: "This username is already used in this company." },
      { row: 5, id: 41, password: null },
    ]);
    expect(auditService.log).toHaveBeenCalledTimes(1);
    expect(auditService.log).toHaveBeenCalledWith({
      eventType: "USER_IMPORTED",
      entityType: "User",
      entityId: 41,
      companyId: 2,
      performedBy: 10,
      newValue: { access: "INVITE", row: 5 },
      ipAddress: "10.0.0.1",
      userAgent: "jest",
    });
  });

  it("stops on any other database error", async () => {
    // Arrange
    inviteRepository.insertPerson.mockRejectedValue(new Error("db down"));

    // Act
    const run = service.importBatch(USERS.admin, {
      rows: [person(2, "a@globex.test", "Employee")], access: "INVITE",
    }, REQUEST);

    // Assert
    await expect(run).rejects.toThrow("db down");
    expect(auditService.log).not.toHaveBeenCalled();
  });
});
