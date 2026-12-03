jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const request = require("supertest");
const db = require("../config/db");
const app = require("../app");
const { XHR, USERS, authCookie } = require("../../test/helpers/apiHarness");

const VALID = Object.freeze({ role: "EMPLOYEE", email: "new@globex.test", firstName: "New" });

function post(url, body, user) {
  const req = request(app).post(`/api/v1${url}`).set(XHR);
  return (user ? req.set("Cookie", authCookie(user)) : req).send(body);
}

beforeEach(() => {
  db.reset();
});

describe("POST /api/v1/invites", () => {
  it("refuses an EMPLOYEE", async () => {
    // Act
    const res = await post("/invites", VALID, USERS.employee);

    // Assert
    expect(res.status).toBe(403);
    expect(db.calls).toHaveLength(0);
  });

  it.each([
    ["a bad email", { ...VALID, email: "nope" }],
    ["no first name", { ...VALID, firstName: " " }],
    ["an unknown role", { ...VALID, role: "SUPER_ADMIN" }],
  ])("returns 400 for %s", async (_label, body) => {
    // Act
    const res = await post("/invites", body, USERS.admin);

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe("VALIDATION_FAILED");
    expect(db.calls).toHaveLength(0);
  });

  it("refuses a manager inviting a manager before touching the database", async () => {
    // Act
    const res = await post("/invites", { ...VALID, role: "MANAGER" }, USERS.manager);

    // Assert
    expect(res.status).toBe(403);
    expect(res.body.errorCode).toBe("FORBIDDEN");
    expect(db.calls).toHaveLength(0);
  });
});

describe("public invite routes", () => {
  it("answers a malformed link with AUTH_INVITE_INVALID and no lookup", async () => {
    // Act
    const res = await post("/auth/invite/details", { token: "not-a-real-token" });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe("AUTH_INVITE_INVALID");
    expect(db.calls).toHaveLength(0);
  });

  it("requires a session to change the password", async () => {
    // Act
    const res = await post("/auth/change-password", {
      currentPassword: "a", newPassword: "new-password-1",
    });

    // Assert
    expect(res.status).toBe(401);
  });
});
