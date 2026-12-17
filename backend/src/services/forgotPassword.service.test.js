jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/user.repository");
jest.mock("../repositories/passwordResetCode.repository");
jest.mock("../repositories/userPassword.repository");
jest.mock("./mail.service");
jest.mock("./audit.service", () => ({ log: jest.fn() }));

const argon2 = require("argon2");
const db = require("../config/db");
const userRepository = require("../repositories/user.repository");
const resetCodeRepository = require("../repositories/passwordResetCode.repository");
const userPasswordRepository = require("../repositories/userPassword.repository");
const mailService = require("./mail.service");
const auditService = require("./audit.service");
const service = require("./forgotPassword.service");

const CTX = { ip: "10.0.0.7", userAgent: "jest-agent" };
const USER = { id: 30, company_id: 2, email: "eve@globex.test" };
const TYPED = { companyCode: "Globex", login: "eve" };
const found = (row) => ({ companyFound: true, row });

function auditEvents() {
  return auditService.log.mock.calls.map(([entry]) => [entry.eventType, entry.newValue]);
}

async function liveCode(code) {
  return { id: 5, code_hash: await argon2.hash(code), attempt_count: 0 };
}

function resetWith(code) {
  return service.resetPassword({
    ...TYPED, code, newPassword: "new-password-1", ...CTX,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  db.reset();
  userRepository.findActiveForLogin.mockResolvedValue(found(USER));
  resetCodeRepository.requestedWithin.mockResolvedValue(false);
  resetCodeRepository.replace.mockResolvedValue(5);
  mailService.send.mockResolvedValue(true);
});

describe("forgotPassword.service generateCode", () => {
  it("makes six digits, keeping leading zeros", () => {
    // Act
    const codes = Array.from({ length: 50 }, () => service.generateCode());

    // Assert
    codes.forEach((code) => expect(code).toMatch(/^\d{6}$/));
  });
});

describe("forgotPassword.service requestCode", () => {
  it("stores only a hash of the code, valid 10 minutes, and emails the code", async () => {
    // Act
    const { task } = await service.requestCode({ ...TYPED, ...CTX });
    await task;

    // Assert
    expect(userRepository.findActiveForLogin).toHaveBeenCalledWith("Globex", "eve");
    const stored = resetCodeRepository.replace.mock.calls[0][0];
    const mail = mailService.send.mock.calls[0][0];
    const code = mail.subject.slice(0, 6);
    expect(stored).toMatchObject({
      userId: 30, companyId: 2, purpose: "RESET", ip: CTX.ip, createdBy: 30,
    });
    expect(stored.codeHash).not.toContain(code);
    await expect(argon2.verify(stored.codeHash, code)).resolves.toBe(true);

    expect(stored.validMinutes).toBe(10);
    expect(resetCodeRepository.requestedWithin).toHaveBeenCalledWith(30, "RESET", 60);
    expect(mail.to).toBe(USER.email);
    expect(mail.text).toContain(code);
    expect(auditEvents()).toEqual([["AUTH_PASSWORD_RESET_REQUESTED", { sent: true }]]);
  });

  it.each([
    ["an unknown company", false, "UNKNOWN_COMPANY"],
    ["an unknown person", true, "UNKNOWN_USER"],
  ])("does nothing visible for %s except an audit row", async (_label, companyFound, reason) => {
    // Arrange
    userRepository.findActiveForLogin.mockResolvedValue({ companyFound, row: null });

    // Act
    const { task } = await service.requestCode({
      companyCode: "nope", login: "nobody", password: "never-logged", ...CTX,
    });
    await task;

    // Assert
    expect(resetCodeRepository.replace).not.toHaveBeenCalled();
    expect(mailService.send).not.toHaveBeenCalled();
    expect(auditEvents()).toEqual([["AUTH_PASSWORD_RESET_REQUESTED",
      {
        sent: false, reason, companyCode: "nope", login: "nobody",
      }]]);
  });

  it("sends nothing to someone without an email (their admin resets it)", async () => {
    // Arrange
    userRepository.findActiveForLogin.mockResolvedValue(found({ ...USER, email: null }));

    // Act
    const { task } = await service.requestCode({ ...TYPED, ...CTX });
    await task;

    // Assert
    expect(resetCodeRepository.replace).not.toHaveBeenCalled();
    expect(mailService.send).not.toHaveBeenCalled();
    const [entry] = auditService.log.mock.calls[0];
    expect(entry).toMatchObject({
      eventType: "AUTH_PASSWORD_RESET_REQUESTED",
      entityId: 30,
      companyId: 2,
      newValue: { sent: false, reason: "NO_EMAIL" },
    });
  });

  it("sends nothing when the last code was asked for under a minute ago", async () => {
    // Arrange
    resetCodeRepository.requestedWithin.mockResolvedValue(true);

    // Act
    const { task } = await service.requestCode({ ...TYPED, ...CTX });
    await task;

    // Assert
    expect(resetCodeRepository.replace).not.toHaveBeenCalled();
    expect(mailService.send).not.toHaveBeenCalled();
    expect(auditEvents()[0][1]).toEqual({ sent: false, reason: "COOLDOWN" });
  });

  it("records a failed email instead of failing the request", async () => {
    // Arrange
    mailService.send.mockRejectedValue(new Error("SMTP down"));

    // Act
    const { task } = await service.requestCode({ ...TYPED, ...CTX });
    await task;

    // Assert
    expect(auditEvents()).toEqual([["AUTH_PASSWORD_RESET_REQUESTED", { sent: false }]]);
  });
});

describe("forgotPassword.service resetPassword", () => {
  it("uses the code, sets an Argon2id password and signs out every session", async () => {
    // Arrange
    resetCodeRepository.findLive.mockResolvedValue(await liveCode("123456"));
    resetCodeRepository.consume.mockResolvedValue(true);
    userPasswordRepository.resetPasswordIn.mockResolvedValue({ updated: true, revokedSessions: 2 });

    // Act
    await resetWith("123456");

    // Assert
    expect(resetCodeRepository.findLive).toHaveBeenCalledWith(30, "RESET", 5);
    expect(resetCodeRepository.consume).toHaveBeenCalledWith(expect.anything(), 5);
    const entry = userPasswordRepository.resetPasswordIn.mock.calls[0][1];
    expect(entry).toMatchObject({ userId: 30, updatedBy: 30, passwordIterations: 0 });
    await expect(argon2.verify(entry.passwordHash, "new-password-1")).resolves.toBe(true);
    expect(db.transactionLog()).toEqual(["BEGIN", "COMMIT"]);
    expect(auditEvents()).toEqual([["AUTH_PASSWORD_RESET_COMPLETED", { revokedSessions: 2 }]]);
  });

  it("counts a wrong code and changes nothing", async () => {
    // Arrange
    resetCodeRepository.findLive.mockResolvedValue(await liveCode("123456"));
    resetCodeRepository.recordFailedAttempt.mockResolvedValue(1);

    // Act
    const run = resetWith("654321");

    // Assert
    await expect(run).rejects.toMatchObject({ status: 400, errorCode: "AUTH_RESET_CODE_INVALID" });
    expect(resetCodeRepository.recordFailedAttempt).toHaveBeenCalledWith(5);
    expect(userPasswordRepository.resetPasswordIn).not.toHaveBeenCalled();
    expect(auditEvents()).toEqual([["AUTH_PASSWORD_RESET_FAILED",
      { reason: "WRONG_CODE", attemptCount: 1 }]]);
  });

  it.each([
    ["no live code", found(USER), "NO_LIVE_CODE"],
    ["an unknown person", found(null), "UNKNOWN_USER"],
    ["an unknown company", { companyFound: false, row: null }, "UNKNOWN_COMPANY"],
  ])("gives the same 400 for %s", async (_label, match, reason) => {
    // Arrange
    userRepository.findActiveForLogin.mockResolvedValue(match);
    resetCodeRepository.findLive.mockResolvedValue(null);

    // Act
    const run = resetWith("123456");

    // Assert
    await expect(run).rejects.toMatchObject({ status: 400, errorCode: "AUTH_RESET_CODE_INVALID" });
    expect(auditEvents()[0][1].reason).toBe(reason);
    expect(auditEvents()[0][1]).not.toHaveProperty("sent");
    expect(userPasswordRepository.resetPasswordIn).not.toHaveBeenCalled();
  });

  it("changes nothing when another request used the code first", async () => {
    // Arrange
    resetCodeRepository.findLive.mockResolvedValue(await liveCode("123456"));
    resetCodeRepository.consume.mockResolvedValue(false);

    // Act
    const run = resetWith("123456");

    // Assert
    await expect(run).rejects.toMatchObject({ errorCode: "AUTH_RESET_CODE_INVALID" });
    expect(userPasswordRepository.resetPasswordIn).not.toHaveBeenCalled();
    expect(db.transactionLog()).toEqual(["BEGIN", "ROLLBACK"]);
  });
});
