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
  userRow,
  installFakeTokenStore,
  cookieHeader,
  cookieValue,
} = require("../../test/helpers/authFixtures");

// Logout, plus the routes outside /auth that the auth layer guards or leaves open.
const XHR = { "X-Requested-With": "XMLHttpRequest" };

let tokenStore;

function login() {
  return request(app)
    .post("/api/v1/auth/login")
    .set(XHR)
    .send({ companyCode: "globex", login: "mgr", password: PASSWORD });
}

beforeEach(() => {
  tokenStore = installFakeTokenStore(refreshTokenRepository);
  auditLogRepository.insert.mockResolvedValue(undefined);
  userRepository.findActiveForLogin.mockResolvedValue(loginMatch(userRow()));
  userRepository.findActiveById.mockResolvedValue(userRow());
});

describe("POST /api/v1/auth/logout", () => {
  it("clears all cookies and revokes the token family, even without an access token", async () => {
    // Arrange
    const loginResponse = await login();

    // Act
    const response = await request(app)
      .post("/api/v1/auth/logout")
      .set(XHR)
      .set("Cookie", cookieValue(loginResponse, "wk_rt"));

    // Assert
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ success: true, data: null, message: "Logged out." });
    ["wk_at", "wk_rt", "wk_session"].forEach((name) => {
      expect(cookieHeader(response, name)).toMatch(/Expires=Thu, 01 Jan 1970/);
    });
    expect(tokenStore[0].revoked_reason).toBe("LOGOUT");
  });

  it("still clears cookies and returns the error when revocation fails", async () => {
    // Arrange
    refreshTokenRepository.findByHash.mockRejectedValue(new Error("db down"));

    // Act
    const response = await request(app).post("/api/v1/auth/logout").set(XHR)
      .set("Cookie", "wk_rt=abc");

    // Assert
    expect(response.status).toBe(500);
    expect(cookieHeader(response, "wk_at")).toMatch(/Expires=Thu, 01 Jan 1970/);
  });
});

describe("protected and unknown routes", () => {
  it("returns 401 for GET /api/v1/companies without a cookie", async () => {
    // Arrange / Act
    const response = await request(app).get("/api/v1/companies");

    // Assert
    expect(response.status).toBe(401);
    expect(response.body.errorCode).toBe("AUTH_REQUIRED");
  });

  it("serves /api/v1/health without authentication", async () => {
    // Arrange / Act
    const response = await request(app).get("/api/v1/health");

    // Assert
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.headers["x-powered-by"]).toBeUndefined();
  });

  it("returns 404 NOT_FOUND outside /api/v1", async () => {
    // Arrange / Act
    const response = await request(app).get("/api/companies");

    // Assert
    expect(response.status).toBe(404);
    expect(response.body.errorCode).toBe("NOT_FOUND");
  });
});
