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
  it("answers the same way for any company code and username or email", async () => {
    // Act
    const res = await post(
      "forgot-password",
      { companyCode: " Globex ", login: " Eve@Globex.test " },
      "10.1.1.2",
    );

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/^If this account exists and has an email address/);
    expect(forgotPasswordService.requestCode).toHaveBeenCalledWith(
      expect.objectContaining({ companyCode: "Globex", login: "Eve@Globex.test" }),
    );
  });

  it.each([
    ["no company code", { login: "eve" }],
    ["no username or email", { companyCode: "globex", login: "  " }],
    ["the old email-only body", { email: "eve@globex.test" }],
  ])("rejects %s before doing any work", async (_label, body) => {
    // Act
    const res = await post("forgot-password", body, "10.1.1.3");

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe("VALIDATION_FAILED");
    expect(forgotPasswordService.requestCode).not.toHaveBeenCalled();
  });

  it("allows only 5 requests per account in 15 minutes", async () => {
    // Arrange
    const body = { companyCode: "globex", login: "flood" };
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
  const VALID = {
    companyCode: "globex", login: "eve", code: "012345", newPassword: "new-password-1",
  };

  it("changes the password with a valid code", async () => {
    // Act
    const res = await post("reset-password", VALID, "10.1.2.1");

    // Assert
    expect(res.status).toBe(200);
    expect(forgotPasswordService.resetPassword).toHaveBeenCalledWith(
      expect.objectContaining({
        companyCode: "globex", login: "eve", code: "012345", newPassword: "new-password-1",
      }),
    );
  });

  it.each([
    ["a 5-digit code", { code: "12345" }],
    ["letters in the code", { code: "12a456" }],
    ["a short password", { newPassword: "short" }],
    ["no company code", { companyCode: "" }],
    ["no username or email", { login: undefined }],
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
