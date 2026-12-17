const crypto = require("node:crypto");
const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const refreshTokenRepository = require("../../src/repositories/refreshToken.repository");
const userRepository = require("../../src/repositories/user.repository");
const passwordService = require("../../src/services/password.service");
const mailService = require("../../src/services/mail.service");
const forgotPassword = require("../../src/services/forgotPassword.service");

const CTX = Object.freeze({ ip: "10.0.0.9", userAgent: "forgot-password-test" });
const EVE = "eve@globex.test";
// Eve signs in with the Globex company code and her username or email.
const GLOBEX = "Globex";

let db;
let sendSpy;

// Asks for a code and returns the one that was "emailed".
async function requestCode(login = EVE, companyCode = GLOBEX) {
  sendSpy.mockClear();
  const { task } = await forgotPassword.requestCode({ companyCode, login, ...CTX });
  await task;
  return sendSpy.mock.calls.length ? sendSpy.mock.calls[0][0].subject.slice(0, 6) : null;
}

function reset(code, newPassword = "brand-new-pass") {
  return forgotPassword.resetPassword({
    companyCode: GLOBEX, login: "Employee", code, newPassword, ...CTX,
  });
}

async function codeRows() {
  const { rows } = await db.query(`
    SELECT attempt_count, used_at, is_deleted FROM password_reset_codes
    WHERE user_id = 30 ORDER BY id
  `);
  return rows;
}

// Lets the next request skip the 60-second resend cooldown.
async function ageCodes() {
  await db.query(
    "UPDATE password_reset_codes SET created_at = now() - interval '2 minutes' WHERE user_id = 30",
  );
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

describe("forgot password against PostgreSQL", () => {
  it("resets the password with the emailed code and signs out every session", async () => {
    // Arrange
    await refreshTokenRepository.insert({
      userId: 30,
      companyId: 2,
      tokenHash: crypto.randomBytes(32).toString("hex"),
      familyId: crypto.randomUUID(),
      isPersistent: true,
      expiresAtUtc: new Date(Date.now() + 3600 * 1000),
      createdByIp: "10.0.0.1",
      userAgent: "old-session",
    });
    const code = await requestCode();

    // Act
    await reset(code);

    // Assert
    const { row } = await userRepository.findActiveForLogin(GLOBEX, EVE);
    await expect(passwordService.verifyPassword(row, "brand-new-pass")).resolves.toBe(true);
    const { rows: live } = await db.query(
      "SELECT count(*)::int AS n FROM refresh_tokens WHERE user_id = 30 AND revoked_at IS NULL",
    );
    expect(live[0].n).toBe(0);
    expect((await codeRows())[0].used_at).not.toBeNull();
    const { rows: audit } = await db.query(`
      SELECT event_type FROM audit_logs
      WHERE entity_type = 'User' AND entity_id = '30' AND event_type LIKE 'AUTH_PASSWORD_RESET_%'
      ORDER BY id
    `);
    expect(audit.map((a) => a.event_type)).toEqual([
      "AUTH_PASSWORD_RESET_REQUESTED", "AUTH_PASSWORD_RESET_COMPLETED",
    ]);
  });

  it("lets a code work only once", async () => {
    // Arrange
    const code = await requestCode();
    await reset(code);

    // Act
    const again = reset(code, "another-pass-1");

    // Assert
    await expect(again).rejects.toMatchObject({ errorCode: "AUTH_RESET_CODE_INVALID" });
  });

  it("kills a code after 5 wrong tries, even for the right code", async () => {
    // Arrange
    const code = await requestCode();
    const wrong = code === "000000" ? "111111" : "000000";
    await [1, 2, 3, 4, 5].reduce(
      (previous) => previous.then(() => reset(wrong).catch(() => {})),
      Promise.resolve(),
    );

    // Act
    const run = reset(code);

    // Assert
    await expect(run).rejects.toMatchObject({ errorCode: "AUTH_RESET_CODE_INVALID" });
    expect((await codeRows())[0].attempt_count).toBe(5);
  });

  it("retires the old code when a new one is sent, and holds resends for a minute", async () => {
    // Arrange
    const first = await requestCode();
    const duringCooldown = await requestCode();
    await ageCodes();

    // Act
    const second = await requestCode();

    // Assert
    expect(duringCooldown).toBeNull();
    expect((await codeRows()).map((r) => r.is_deleted)).toEqual([true, false]);
    if (first !== second) {
      await expect(reset(first)).rejects.toMatchObject({ errorCode: "AUTH_RESET_CODE_INVALID" });
    }
    await expect(reset(second)).resolves.toBeUndefined();
  });

  it.each([
    ["an email without an account", "nobody@globex.test", GLOBEX],
    ["Eve under another company code", EVE, "acme"],
    ["an unknown company code", EVE, "no-such-company"],
  ])("sends nothing for %s", async (_label, login, companyCode) => {
    // Act
    const code = await requestCode(login, companyCode);

    // Assert
    expect(code).toBeNull();
    const { rows } = await db.query("SELECT count(*)::int AS n FROM password_reset_codes");
    expect(rows[0].n).toBe(0);
  });

  it("sends nothing to someone without an email (their admin resets the password)", async () => {
    // Arrange
    await db.query("UPDATE users SET email = NULL WHERE id = 30");

    // Act
    const code = await requestCode("employee");

    // Assert
    expect(code).toBeNull();
    const { rows } = await db.query(
      "SELECT new_value FROM audit_logs WHERE event_type = 'AUTH_PASSWORD_RESET_REQUESTED'"
        + " ORDER BY id DESC LIMIT 1",
    );
    expect(rows[0].new_value).toMatchObject({ sent: false, reason: "NO_EMAIL" });
  });
});
