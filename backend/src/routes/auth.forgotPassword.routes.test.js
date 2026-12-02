jest.mock("../services/forgotPassword.service");

const request = require("supertest");
const app = require("../app");
const forgotPasswordService = require("../services/forgotPassword.service");
const AppError = require("../utils/AppError");

const XHR = { "X-Requested-With": "XMLHttpRequest" };

function post(path, body, ip = "10.1.1.1") {
  return request(app)
    .post(`/api/v1/auth/${path}`)
    .set(XHR)
    .set("X-Forwarded-For", ip)
    .send(body);
}

beforeEach(() => {
  forgotPasswordService.requestCode.mockResolvedValue({ task: Promise.resolve() });
  forgotPasswordService.resetPassword.mockResolvedValue(undefined);
});

describe("POST /api/v1/auth/forgot-password", () => {
  it("answers the same way for any well-formed email", async () => {
    // Act
    const res = await post("forgot-password", { email: " Eve@Globex.test " }, "10.1.1.2");

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/^If this email is registered/);
    expect(forgotPasswordService.requestCode).toHaveBeenCalledWith(
      expect.objectContaining({ email: "Eve@Globex.test" }),
    );
  });

  it("rejects a malformed email before doing any work", async () => {
    // Act
    const res = await post("forgot-password", { email: "not-an-email" }, "10.1.1.3");

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe("VALIDATION_FAILED");
    expect(forgotPasswordService.requestCode).not.toHaveBeenCalled();
  });

  it("allows only 5 requests per email in 15 minutes", async () => {
    // Arrange
    const body = { email: "flood@globex.test" };
    await Array.from({ length: 5 }).reduce(
      (previous) => previous.then(() => post("forgot-password", body, "10.1.1.4")),
      Promise.resolve(),
    );

    // Act
    const res = await post("forgot-password", body, "10.1.1.4");

    // Assert
    expect(res.status).toBe(429);
    expect(res.body.errorCode).toBe("RATE_LIMITED");
  });
});

describe("POST /api/v1/auth/reset-password", () => {
  const VALID = { email: "eve@globex.test", code: "012345", newPassword: "new-password-1" };

  it("changes the password with a valid code", async () => {
    // Act
    const res = await post("reset-password", VALID, "10.1.2.1");

    // Assert
    expect(res.status).toBe(200);
    expect(forgotPasswordService.resetPassword).toHaveBeenCalledWith(
      expect.objectContaining({ code: "012345", newPassword: "new-password-1" }),
    );
  });

  it.each([
    ["a 5-digit code", { code: "12345" }],
    ["letters in the code", { code: "12a456" }],
    ["a short password", { newPassword: "short" }],
  ])("rejects %s", async (_label, change) => {
    // Act
    const res = await post("reset-password", { ...VALID, ...change }, "10.1.2.2");

    // Assert
    expect(res.status).toBe(400);
    expect(forgotPasswordService.resetPassword).not.toHaveBeenCalled();
  });

  it("passes on the service's invalid-code answer", async () => {
    // Arrange
    forgotPasswordService.resetPassword.mockRejectedValue(
      new AppError(400, "AUTH_RESET_CODE_INVALID", "The code is wrong or has expired."),
    );

    // Act
    const res = await post("reset-password", VALID, "10.1.2.3");

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe("AUTH_RESET_CODE_INVALID");
  });

  it("needs the CSRF header like every other POST", async () => {
    // Act
    const res = await request(app).post("/api/v1/auth/reset-password").send(VALID);

    // Assert
    expect(res.status).toBe(403);
  });
});
