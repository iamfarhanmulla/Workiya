const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const { mockResponse } = require("../helpers/mockResponse");
const { USERS } = require("../helpers/apiHarness");
const userController = require("../../src/controllers/user.controller");

let db;

// The Users page "Edit user" request for employee 30 (Globex, reports to manager 20).
function editEve(companyId) {
  return {
    user: USERS.superAdmin,
    params: { id: "30" },
    body: {
      firstName: "Eve",
      lastName: "Employee",
      email: "eve@globex.test",
      username: "employee",
      displayName: "Eve Employee",
      roleId: 3,
      companyId,
      managerId: 20,
      isActive: 1,
    },
    ip: "10.0.0.9",
    get: () => "company-move-test",
  };
}

async function eve() {
  const { rows } = await db.query(
    "SELECT company_id, manager_id, designation_id FROM users WHERE id = 30",
  );
  return rows[0];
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

describe("moving a person to another company", () => {
  it("moves a person without saved work and drops the old company's manager", async () => {
    // Arrange
    const res = mockResponse();

    // Act
    await userController.update(editEve(1), res);

    // Assert
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    expect(await eve()).toEqual({ company_id: 1, manager_id: null, designation_id: null });
  });

  it("refuses a person with saved work and changes nothing", async () => {
    // Arrange
    const { rows } = await db.query(
      "INSERT INTO accounts (company_id, name) VALUES (2, 'Dr. A') RETURNING id",
    );
    await db.query(
      `INSERT INTO account_assignments (company_id, account_id, user_id, source)
       VALUES (2, @accountId, 30, 'MANUAL')`,
      { accountId: rows[0].id },
    );
    const res = mockResponse();

    // Act
    await userController.update(editEve(1), res);

    // Assert
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      errorCode: "COMPANY_MOVE_BLOCKED",
      message: expect.stringMatching(/^Eve Employee has 1 client in Globex\./),
    }));
    expect(await eve()).toEqual({ company_id: 2, manager_id: 20, designation_id: null });
  });

  it("refuses a manager who has a team", async () => {
    // Arrange
    const res = mockResponse();
    const request = editEve(1);
    request.params.id = "20";
    Object.assign(request.body, {
      firstName: "Max",
      lastName: "Manager",
      email: "manager@globex.test",
      username: "manager",
      displayName: "Max Manager",
      roleId: 4,
      managerId: null,
    });

    // Act
    await userController.update(request, res);

    // Assert
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      message: expect.stringMatching(/1 person reporting to them/),
    }));
  });

  it("saves an edit that keeps the company as before", async () => {
    // Arrange
    const res = mockResponse();

    // Act
    await userController.update(editEve(2), res);

    // Assert
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: true }));
    expect(await eve()).toEqual({ company_id: 2, manager_id: 20, designation_id: null });
  });
});
