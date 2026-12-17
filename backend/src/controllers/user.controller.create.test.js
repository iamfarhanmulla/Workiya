jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../services/seatLimit.service");
jest.mock("../services/changeAudit");
// "Reports to" has its own tests (reportsTo.service); here it keeps what the form sent.
jest.mock("../services/reportsTo.service", () => ({
  managerFor: async ({ managerId }) => (Number(managerId) || null),
}));

const request = require("supertest");
const db = require("../config/db");
const app = require("../app");
const {
  XHR, USERS, authCookie, rows,
} = require("../../test/helpers/apiHarness");

function call(method, url, user = USERS.admin) {
  return request(app)[method](`/api/v1${url}`).set(XHR).set("Cookie", authCookie(user));
}

const NEW_USER = {
  email: "new@example.com", password: "Str0ng!Pass", roleId: 3, firstName: "Nia",
};

// userIdentity.repository: the username and email are free in the company.
const FREE = rows({ username_taken: false, email_taken: false });

beforeEach(() => {
  db.reset();
});

describe("user.controller create", () => {
  it.each([
    ["no email", { password: "Str0ng!Pass", roleId: 3 }, /required/],
    ["no first name", { ...NEW_USER, firstName: "  " }, /First name is required/],
    ["a short password", { ...NEW_USER, password: "short" }, /at least 8/],
  ])("returns 400 for %s", async (_label, body, message) => {
    // Act
    const res = await call("post", "/users").send(body);

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(message);
  });

  it("returns 403 when an ADMIN creates a user in another company", async () => {
    // Act
    const res = await call("post", "/users").send({ ...NEW_USER, companyId: 3 });

    // Assert
    expect(res.status).toBe(403);
    expect(db.calls).toHaveLength(0);
  });

  it("returns 403 when an ADMIN creates a SUPER_ADMIN", async () => {
    // Arrange
    db.reset([rows({ code: "SUPER_ADMIN" })]);

    // Act
    const res = await call("post", "/users").send({ ...NEW_USER, roleId: 1 });

    // Assert
    expect(res.status).toBe(403);
    expect(db.calls).toHaveLength(1);
  });

  it("returns 409 USERNAME_TAKEN for a username used in the company (any case)", async () => {
    // Arrange
    db.reset([rows({ code: "EMPLOYEE" }), rows({ username_taken: true, email_taken: false })]);

    // Act
    const res = await call("post", "/users").send({ ...NEW_USER, username: "Asha" });

    // Assert
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      success: false,
      message: "This username is already used in this company.",
      errorCode: "USERNAME_TAKEN",
    });
    expect(db.calls[1].params).toEqual({
      companyId: 2, username: "Asha", email: "new@example.com", excludeUserId: null,
    });
    expect(db.calls).toHaveLength(2);
  });

  it(
    "returns 409 USERNAME_TAKEN when the database refuses a username saved meanwhile",
    async () => {
      // Arrange
      const taken = Object.assign(new Error("duplicate key"), {
        code: "23505", constraint: "ux_users_company_username_ci",
      });
      db.reset([rows({ code: "EMPLOYEE" }), FREE, taken]);

      // Act
      const res = await call("post", "/users").send({ ...NEW_USER, username: "asha" });

      // Assert
      expect(res.status).toBe(409);
      expect(res.body.errorCode).toBe("USERNAME_TAKEN");
    },
  );

  it("returns 409 EMAIL_TAKEN for an email used in the company", async () => {
    // Arrange
    db.reset([rows({ code: "EMPLOYEE" }), rows({ username_taken: false, email_taken: true })]);

    // Act
    const res = await call("post", "/users").send(NEW_USER);

    // Assert
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      success: false,
      message: "This email is already used in this company.",
      errorCode: "EMAIL_TAKEN",
    });
    expect(db.calls[1].params).toMatchObject({ companyId: 2, email: "new@example.com" });
  });

  it("returns 409 EMAIL_TAKEN when the database refuses an email saved meanwhile", async () => {
    // Arrange
    const taken = Object.assign(new Error("duplicate key"), {
      code: "23505", constraint: "ux_users_company_email",
    });
    db.reset([rows({ code: "EMPLOYEE" }), FREE, taken]);

    // Act
    const res = await call("post", "/users").send(NEW_USER);

    // Assert
    expect(res.status).toBe(409);
    expect(res.body.errorCode).toBe("EMAIL_TAKEN");
  });

  it("creates the user in the ADMIN's company with an Argon2id hash "
    + "and no plain password", async () => {
    // Arrange
    db.reset([rows({ code: "EMPLOYEE" }), FREE, rows({ id: 42 })]);

    // Act
    const res = await call("post", "/users").send(NEW_USER);

    // Assert
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ success: true, message: "User created.", id: 42 });
    const insert = db.calls[2].params;
    expect(insert).toMatchObject({
      companyId: 2,
      roleId: 3,
      email: "new@example.com",
      passwordSalt: "",
      passwordIterations: 0,
      managerId: null,
      createdBy: 10,
    });
    expect(insert.passwordHash).toMatch(/^\$argon2id\$/);
    expect(Object.values(insert)).not.toContain("Str0ng!Pass");
  });

  it("lets a SUPER_ADMIN create a user in a chosen company", async () => {
    // Arrange
    db.reset([rows({ code: "ADMIN" }), FREE, rows({ id: 43 })]);

    // Act
    const res = await call("post", "/users", USERS.superAdmin)
      .send({ ...NEW_USER, roleId: 2, companyId: 1 });

    // Assert
    expect(res.status).toBe(201);
    expect(db.calls[1].params.companyId).toBe(1);
    expect(db.calls[2].params.companyId).toBe(1);
  });

  it("creates a new SUPER_ADMIN without a company, even when one was picked", async () => {
    // Arrange
    db.reset([rows({ code: "SUPER_ADMIN" }), FREE, rows({ id: 44 })]);

    // Act
    const res = await call("post", "/users", USERS.superAdmin)
      .send({ ...NEW_USER, roleId: 1, companyId: 1 });

    // Assert
    expect(res.status).toBe(201);
    expect(db.calls[1].params.companyId).toBeNull();
    expect(db.calls[2].params.companyId).toBeNull();
  });

  it("returns 400 'Choose a company first.' when a SUPER_ADMIN picks no company", async () => {
    // Arrange
    db.reset([rows({ code: "ADMIN" })]);

    // Act
    const res = await call("post", "/users", USERS.superAdmin).send({ ...NEW_USER, roleId: 2 });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false, message: "Choose a company first.", errorCode: "COMPANY_REQUIRED",
    });
    expect(db.calls).toHaveLength(1);
  });
});

describe("user.controller database errors", () => {
  it.each([
    ["get", "/users"],
    ["get", "/users/7"],
    ["post", "/users"],
    ["put", "/users/7"],
    ["delete", "/users/7"],
    ["get", "/users/roles"],
    ["get", "/users/companies"],
  ])("returns 500 for %s %s", async (method, url) => {
    // Arrange
    db.reset([new Error("db down")]);

    // Act
    const res = await call(method, url, USERS.superAdmin).send({ ...NEW_USER, companyId: 2 });

    // Assert
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ success: false, message: "Database error." });
  });
});
