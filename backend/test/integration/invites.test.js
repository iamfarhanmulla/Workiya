const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const { USERS } = require("../helpers/apiHarness");
const adminUsers = require("../../src/repositories/adminUser.repository");
const userRepository = require("../../src/repositories/user.repository");
const mailService = require("../../src/services/mail.service");
const authService = require("../../src/services/auth.service");
const inviteService = require("../../src/services/invite.service");
const forgotPassword = require("../../src/services/forgotPassword.service");
const passwordReset = require("../../src/services/passwordReset.service");
const passwordChange = require("../../src/services/passwordChange.service");

const CTX = Object.freeze({ ip: "10.0.0.7", userAgent: "invite-test" });
const REQ = Object.freeze({ ip: CTX.ip, get: () => CTX.userAgent });
const PRIYA = Object.freeze({
  role: "EMPLOYEE", email: "priya@globex.test", firstName: "Priya", lastName: "Nair",
});

let db;
let sendSpy;

// The token from the last emailed invite link.
function lastMail() {
  return sendSpy.mock.calls[sendSpy.mock.calls.length - 1][0];
}

function lastToken() {
  const { text } = sendSpy.mock.calls[sendSpy.mock.calls.length - 1][0];
  return text.match(/#token=([A-Za-z0-9_-]{43})/)[1];
}

async function inviteStatus(kind, id) {
  const row = await adminUsers.findById(kind, USERS.admin, id);
  return row.InviteStatus;
}

function accept(token, newPassword = "priya-own-pass") {
  return inviteService.accept({ token, newPassword, ...CTX });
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

describe("invites against PostgreSQL", () => {
  it("invites, shows the invite, then signs the person in with their own password", async () => {
    // Arrange
    const { id } = await inviteService.invite(USERS.admin, { ...PRIYA, managerId: 20 }, CTX);
    const token = lastToken();

    // Act
    const details = await inviteService.details(token);
    const statusBefore = await inviteStatus("employee", id);
    await expect(authService.login({
      companyCode: "globex", login: PRIYA.email, password: "x", ...CTX,
    }))
      .rejects.toMatchObject({ status: 401 });
    const session = await accept(token);

    // Assert
    expect(details).toMatchObject({
      email: PRIYA.email,
      companyName: "Globex",
      companyCode: "globex",
      username: PRIYA.email,
      roleName: "Employee",
      inviterName: "Ada Admin",
      managerName: "Max Manager",
    });
    expect(statusBefore).toBe("Invited");
    expect(session.user).toMatchObject({ id, email: PRIYA.email, mustChangePassword: false });
    expect(await inviteStatus("employee", id)).toBeNull();
    await expect(authService.login({
      companyCode: "GLOBEX", login: PRIYA.email, password: "priya-own-pass", ...CTX,
    }))
      .resolves.toMatchObject({ user: { id } });
    await expect(inviteService.details(token)).rejects.toMatchObject({
      status: 400, errorCode: "AUTH_INVITE_INVALID",
    });
  });

  it("files a manager's invite under their own team and limits what they can do", async () => {
    // Arrange
    const admins = await inviteService.invite(USERS.admin, {
      ...PRIYA, email: "sam@globex.test",
    }, CTX);

    // Act
    const { id } = await inviteService.invite(USERS.manager, { ...PRIYA, managerId: 999 }, CTX);

    // Assert
    const { rows } = await db.query("SELECT manager_id FROM users WHERE id = @id", { id });
    expect(rows[0].manager_id).toBe(20);
    await expect(inviteService.invite(USERS.manager, {
      ...PRIYA, role: "MANAGER", email: "m2@globex.test",
    }, CTX)).rejects.toMatchObject({ status: 403 });
    await expect(inviteService.cancel(USERS.manager, admins.id, CTX))
      .rejects.toMatchObject({ status: 404 });
    await expect(inviteService.cancel(USERS.manager, id, CTX)).resolves.toBeUndefined();
  });

  it("resends with a new link after the cooldown; only the newest link works", async () => {
    // Arrange
    const { id } = await inviteService.invite(USERS.admin, PRIYA, CTX);
    const first = lastToken();
    await expect(inviteService.resend(USERS.admin, id, CTX))
      .rejects.toMatchObject({ status: 429 });
    await db.query(`UPDATE password_reset_codes SET created_at = now() - interval '2 minutes'
      WHERE user_id = @id`, { id });

    // Act
    await inviteService.resend(USERS.admin, id, CTX);
    const second = lastToken();

    // Assert
    expect(second).not.toBe(first);
    await expect(inviteService.details(first)).rejects.toMatchObject({ status: 400 });
    await expect(accept(second)).resolves.toMatchObject({ user: { id } });
  });

  it("cancels an invite: the link dies and the email can be invited again", async () => {
    // Arrange
    const { id } = await inviteService.invite(USERS.admin, PRIYA, CTX);
    const token = lastToken();

    // Act
    await inviteService.cancel(USERS.admin, id, CTX);

    // Assert
    await expect(inviteService.details(token)).rejects.toMatchObject({ status: 400 });
    await expect(inviteService.invite(USERS.admin, PRIYA, CTX)).resolves.toMatchObject({
      emailSent: true,
    });
  });

  it("marks a lapsed link Expired and refuses it", async () => {
    // Arrange
    const { id } = await inviteService.invite(USERS.admin, PRIYA, CTX);
    const token = lastToken();

    // Act
    await db.query(`UPDATE password_reset_codes SET expires_at = now() - interval '1 minute'
      WHERE user_id = @id`, { id });

    // Assert
    expect(await inviteStatus("employee", id)).toBe("Expired");
    await expect(accept(token)).rejects.toMatchObject({ errorCode: "AUTH_INVITE_INVALID" });
  });

  it("refuses an email in use, pointing to Resend for a pending invite", async () => {
    // Arrange
    await inviteService.invite(USERS.admin, PRIYA, CTX);

    // Act / Assert
    await expect(inviteService.invite(USERS.admin, PRIYA, CTX)).rejects.toMatchObject({
      status: 409, errorCode: "EMAIL_TAKEN", message: expect.stringMatching(/Resend/),
    });
    await expect(inviteService.invite(USERS.admin, { ...PRIYA, email: "EVE@globex.test" }, CTX))
      .rejects.toMatchObject({
        status: 409,
        errorCode: "EMAIL_TAKEN",
        message: "This email is already used in this company.",
      });
  });

  it("lets another company invite the same email (unique per company only)", async () => {
    // Act
    const result = await inviteService.invite(
      USERS.superAdmin,
      {
        ...PRIYA, email: "eve@globex.test", role: "EMPLOYEE", companyId: 1,
      },
      CTX,
    );

    // Assert
    expect(result.id).toEqual(expect.any(Number));
    expect(lastMail().text).toContain("Company code: acme");
  });

  it("sends no reset code to a pending invite", async () => {
    // Arrange
    await inviteService.invite(USERS.admin, PRIYA, CTX);
    sendSpy.mockClear();

    // Act
    const { task } = await forgotPassword.requestCode({
      companyCode: "globex", login: PRIYA.email, ...CTX,
    });
    await task;

    // Assert
    expect(sendSpy).not.toHaveBeenCalled();
  });

  it("makes a user replace a password an admin set before anything else", async () => {
    // Arrange
    await passwordReset.resetPassword(USERS.admin, 30, "temp-pass-123", REQ);
    const locked = await authService.login({
      companyCode: "globex", login: "eve@globex.test", password: "temp-pass-123", ...CTX,
    });

    // Act
    const wrong = passwordChange.changePassword({
      userId: 30, currentPassword: "nope", newPassword: "eve-own-pass", ...CTX,
    });
    await expect(wrong).rejects.toMatchObject({ errorCode: "AUTH_CURRENT_PASSWORD_WRONG" });
    const session = await passwordChange.changePassword({
      userId: 30, currentPassword: "temp-pass-123", newPassword: "eve-own-pass", ...CTX,
    });

    // Assert
    expect(locked.user.mustChangePassword).toBe(true);
    expect(session.user.mustChangePassword).toBe(false);
    const row = await userRepository.findActiveWithPasswordById(30);
    expect(row.must_change_password).toBe(false);
  });
});
