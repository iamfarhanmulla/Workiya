jest.mock("../repositories/user.repository");
jest.mock("../repositories/refreshToken.repository");
jest.mock("../repositories/auditLog.repository");

const request = require("supertest");
const app = require("../app");
const userRepository = require("../repositories/user.repository");
const refreshTokenRepository = require("../repositories/refreshToken.repository");
const auditLogRepository = require("../repositories/auditLog.repository");
const {
  TEST_PASSWORD: PASSWORD,
  loginMatch,
  userRow: fixtureUserRow,
  installFakeTokenStore,
  cookieHeader,
  cookieValue,
} = require("../../test/helpers/authFixtures");

const XHR = { "X-Requested-With": "XMLHttpRequest" };
const ADMIN = {
  id: 21,
  company_id: 4,
  company_name: "Medilife",
  company_key: "medilife",
  role_id: 2,
  role_code: "ADMIN",
  role_name: "Admin",
  email: "admin@example.com",
};

let tokenStore;

function userRow(overrides = {}) {
  return fixtureUserRow({ ...ADMIN, ...overrides });
}

function login(body = {}) {
  return request(app)
    .post("/api/v1/auth/login")
    .set(XHR)
    .send({
      companyCode: "medilife", login: "admin", password: PASSWORD, ...body,
    });
}

beforeEach(() => {
  tokenStore = installFakeTokenStore(refreshTokenRepository);
  auditLogRepository.insert.mockResolvedValue(undefined);
  userRepository.findActiveForLogin.mockResolvedValue(loginMatch(userRow()));
  userRepository.findActiveById.mockResolvedValue(userRow());
  userRepository.recordFailedLogin.mockResolvedValue({ failedLoginCount: 1, lockoutEndUtc: null });
});

function ageRotation(seconds) {
  tokenStore
    .filter((t) => t.revoked_reason === "ROTATED")
    .forEach((t) => Object.assign(t, { revoked_at: new Date(Date.now() - seconds * 1000) }));
}

describe("POST /api/v1/auth/login", () => {
  it("sets three HttpOnly SameSite=Strict cookies and returns the user "
    + "in the wrapper", async () => {
    // Arrange / Act
    const response = await login({ rememberMe: true });

    // Assert
    expect(response.status).toBe(200);
    expect(response.body)
      .toMatchObject({ success: true, errorCode: null, message: "Login successful." });
    expect(response.body.data.user)
      .toMatchObject({
        id: 21,
        roleCode: "ADMIN",
        email: "admin@example.com",
        companyName: "Medilife",
        companyCode: "medilife",
      });
    expect(userRepository.findActiveForLogin).toHaveBeenCalledWith("medilife", "admin");
    expect(JSON.stringify(response.body)).not.toMatch(/"password(Hash|Salt|Iterations)?"/i);
    ["wk_at", "wk_rt", "wk_session"].forEach((name) => {
      const cookie = cookieHeader(response, name);
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Strict/);
    });
    expect(cookieHeader(response, "wk_rt")).toMatch(/Path=\/api\/v1\/auth/);
    expect(cookieHeader(response, "wk_rt")).toMatch(/Max-Age=/);
  });

  it("returns 401 for a wrong password", async () => {
    // Arrange / Act
    const response = await login({ password: "wrong-password" });

    // Assert
    expect(response.status).toBe(401);
    expect(response.body)
      .toMatchObject({ success: false, data: null, errorCode: "AUTH_INVALID_CREDENTIALS" });
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("answers a locked account with the same 401 body as a wrong password", async () => {
    // Arrange
    userRepository.findActiveForLogin
      .mockResolvedValue(loginMatch(userRow({ lockout_end_at: new Date(Date.now() + 60000) })));
    const wrong = await login({ password: "wrong-password" });

    // Act
    const locked = await login();

    // Assert
    expect(locked.status).toBe(401);
    expect(locked.body.errorCode).toBe("AUTH_INVALID_CREDENTIALS");
    expect(locked.body.message).toBe(wrong.body.message);
    expect(locked.headers["set-cookie"]).toBeUndefined();
  });

  it("signs in and refreshes a SUPER_ADMIN who has no company", async () => {
    // Arrange
    const superAdmin = userRow({
      id: 1,
      company_id: null,
      company_name: null,
      company_key: null,
      role_id: 1,
      role_code: "SUPER_ADMIN",
    });
    userRepository.findActiveForLogin.mockResolvedValue(loginMatch(superAdmin));
    userRepository.findActiveById.mockResolvedValue(superAdmin);

    // Act
    const loginResponse = await login({ companyCode: "workiya-admin" });
    const refreshed = await request(app)
      .post("/api/v1/auth/refresh")
      .set(XHR)
      .set("Cookie", cookieValue(loginResponse, "wk_rt"));

    // Assert
    expect(loginResponse.status).toBe(200);
    expect(loginResponse.body.data.user)
      .toMatchObject({
        companyId: null, companyName: null, companyCode: null, roleCode: "SUPER_ADMIN",
      });
    expect(userRepository.findActiveForLogin).toHaveBeenCalledWith("workiya-admin", "admin");
    expect(refreshed.status).toBe(200);
    expect(tokenStore.map((t) => t.company_id)).toEqual([null, null]);
  });

  it("returns 403 CSRF_HEADER_MISSING without X-Requested-With", async () => {
    // Arrange / Act
    const response = await request(app)
      .post("/api/v1/auth/login")
      .send({
        companyCode: "medilife", login: "admin", password: PASSWORD,
      });

    // Assert
    expect(response.status).toBe(403);
    expect(response.body.errorCode).toBe("CSRF_HEADER_MISSING");
  });

  it("returns 400 VALIDATION_FAILED for a malformed body", async () => {
    // Arrange / Act
    const response = await login({ rememberMe: "yes" });

    // Assert
    expect(response.status).toBe(400);
    expect(response.body.errorCode).toBe("VALIDATION_FAILED");
  });

  it.each([
    ["company code", { companyCode: "   " }, "Enter your company code."],
    ["username or email", { login: "" }, "Enter your username or email."],
  ])("returns 400 VALIDATION_FAILED without a %s", async (_label, body, message) => {
    // Arrange / Act
    const response = await login(body);

    // Assert
    expect(response.status).toBe(400);
    expect(response.body.errorCode).toBe("VALIDATION_FAILED");
    expect(response.body.message).toContain(message);
    expect(userRepository.findActiveForLogin).not.toHaveBeenCalled();
  });

  it("answers an unknown company code with the same 401 body as a wrong password", async () => {
    // Arrange
    const wrong = await login({ password: "wrong-password" });
    userRepository.findActiveForLogin.mockResolvedValue(loginMatch(null, false));

    // Act
    const unknown = await login({ companyCode: "nope" });

    // Assert
    expect(unknown.status).toBe(401);
    expect(unknown.body.message).toBe("Invalid company code, username or password.");
    expect(unknown.body.message).toBe(wrong.body.message);
    expect(unknown.body.errorCode).toBe(wrong.body.errorCode);
  });

  it("returns 400 INVALID_JSON for unparsable JSON", async () => {
    // Arrange / Act
    const response = await request(app)
      .post("/api/v1/auth/login")
      .set(XHR)
      .set("Content-Type", "application/json")
      .send("{bad json");

    // Assert
    expect(response.status).toBe(400);
    expect(response.body.errorCode).toBe("INVALID_JSON");
  });

  it("returns 500 INTERNAL_ERROR without leaking details when the DB fails", async () => {
    // Arrange
    userRepository.findActiveForLogin.mockRejectedValue(new Error("Connection to db-host failed"));

    // Act
    const response = await login();

    // Assert
    expect(response.status).toBe(500);
    expect(response.body.errorCode).toBe("INTERNAL_ERROR");
    expect(JSON.stringify(response.body)).not.toMatch(/db-host/);
  });
});

describe("GET /api/v1/auth/me", () => {
  it("returns 401 AUTH_REQUIRED without a cookie", async () => {
    // Arrange / Act
    const response = await request(app).get("/api/v1/auth/me");

    // Assert
    expect(response.status).toBe(401);
    expect(response.body.errorCode).toBe("AUTH_REQUIRED");
  });

  it("returns the current user with a valid access cookie", async () => {
    // Arrange
    const loginResponse = await login();

    // Act
    const response = await request(app).get("/api/v1/auth/me")
      .set("Cookie", cookieValue(loginResponse, "wk_at"));

    // Assert
    expect(response.status).toBe(200);
    expect(response.body.data.user)
      .toMatchObject({ id: 21, companyName: "Medilife", companyCode: "medilife" });
  });
});

describe("POST /api/v1/auth/refresh", () => {
  it("rotates the refresh token and detects reuse of the old one", async () => {
    // Arrange
    const loginResponse = await login();
    const firstRefresh = cookieValue(loginResponse, "wk_rt");

    // Act
    const rotated = await request(app).post("/api/v1/auth/refresh").set(XHR)
      .set("Cookie", firstRefresh);
    ageRotation(31);
    const reused = await request(app).post("/api/v1/auth/refresh").set(XHR)
      .set("Cookie", firstRefresh);
    const secondRefresh = cookieValue(rotated, "wk_rt");
    const afterReuse = await request(app).post("/api/v1/auth/refresh").set(XHR)
      .set("Cookie", secondRefresh);

    // Assert
    expect(rotated.status).toBe(200);
    expect(rotated.body.data.user.id).toBe(21);
    expect(secondRefresh).not.toBe(firstRefresh);
    expect(cookieHeader(rotated, "wk_rt")).not.toMatch(/Max-Age/);
    expect(reused.status).toBe(401);
    expect(reused.body.errorCode).toBe("AUTH_REFRESH_REUSED");
    expect(cookieHeader(reused, "wk_rt")).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(afterReuse.status).toBe(401);
    expect(tokenStore.every((t) => t.revoked_at)).toBe(true);
  });

  it("answers a second tab that sends the just-rotated token "
    + "without touching its cookies", async () => {
    // Arrange
    const loginResponse = await login();
    const original = cookieValue(loginResponse, "wk_rt");
    const firstTab = await request(app).post("/api/v1/auth/refresh").set(XHR)
      .set("Cookie", original);

    // Act
    const secondTab = await request(app).post("/api/v1/auth/refresh").set(XHR)
      .set("Cookie", original);

    // Assert
    expect(firstTab.status).toBe(200);
    expect(secondTab.status).toBe(200);
    expect(secondTab.body.data.user.id).toBe(21);
    expect(secondTab.headers["set-cookie"]).toBeUndefined();
    expect(tokenStore.filter((t) => !t.revoked_at)).toHaveLength(1);
  });

  it("keeps the cookies when the refresh fails for a server reason", async () => {
    // Arrange
    refreshTokenRepository.findByHash.mockRejectedValue(new Error("db down"));

    // Act
    const response = await request(app).post("/api/v1/auth/refresh").set(XHR)
      .set("Cookie", "wk_rt=abc");

    // Assert
    expect(response.status).toBe(500);
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("returns 401 AUTH_REFRESH_INVALID without a refresh cookie", async () => {
    // Arrange / Act
    const response = await request(app).post("/api/v1/auth/refresh").set(XHR);

    // Assert
    expect(response.status).toBe(401);
    expect(response.body.errorCode).toBe("AUTH_REFRESH_INVALID");
  });
});
