jest.mock("../repositories/invite.repository");
jest.mock("../repositories/adminUser.repository");
jest.mock("../repositories/user.repository");
jest.mock("../repositories/userIdentity.repository");
jest.mock("./audit.service", () => ({ log: jest.fn() }));
jest.mock("./mail.service");
jest.mock("./seatLimit.service");
jest.mock("./password.service", () => ({
  hashPassword: jest.fn(async () => ({
    passwordHash: "hash", passwordSalt: "", passwordIterations: 0,
  })),
}));

const inviteRepository = require("../repositories/invite.repository");
const adminUsers = require("../repositories/adminUser.repository");
const userRepository = require("../repositories/user.repository");
const identities = require("../repositories/userIdentity.repository");
const mailService = require("./mail.service");
const service = require("./invite.service");
const { USERS } = require("../../test/helpers/apiHarness");

const CTX = { ip: "10.0.0.9", userAgent: "jest" };
const BODY = Object.freeze({ role: "EMPLOYEE", email: "new@globex.test", firstName: "Nia" });
const PENDING = Object.freeze({
  id: 51,
  companyId: 2,
  email: "new@globex.test",
  username: "new@globex.test",
  companyName: "Globex",
  companyCode: "globex",
  roleName: "Employee",
});

const violation = (constraint) => Object.assign(new Error("dup"), { code: "23505", constraint });

beforeEach(() => {
  jest.clearAllMocks();
  inviteRepository.findEmailOwner.mockResolvedValue(null);
  inviteRepository.create.mockResolvedValue(51);
  inviteRepository.findPending.mockResolvedValue(PENDING);
  identities.findTaken.mockResolvedValue({ usernameTaken: false, emailTaken: false });
  adminUsers.roleIdByCode.mockResolvedValue(3);
  userRepository.findActiveById.mockResolvedValue({ first_name: "Ravi", last_name: "S" });
  mailService.send.mockResolvedValue(true);
});

describe("invite.service invite", () => {
  it(
    "checks the email and username in the inviter's company, then emails the company code",
    async () => {
      // Act
      const result = await service.invite(USERS.admin, BODY, CTX);

      // Assert
      expect(result).toEqual({ id: 51, emailSent: true });
      expect(inviteRepository.findEmailOwner).toHaveBeenCalledWith(2, "new@globex.test");
      expect(identities.findTaken).toHaveBeenCalledWith({
        companyId: 2, username: "new@globex.test", email: null, excludeUserId: null,
      });
      const mail = mailService.send.mock.calls[0][0];
      expect(mail.to).toBe("new@globex.test");
      expect(mail.text).toContain("Company code: globex");
      expect(mail.text).toContain("Username: new@globex.test");
    },
  );

  it.each([
    [{ pendingInvite: false }, "This email is already used in this company."],
    [{ pendingInvite: true }, "This person already has an invite. Use Resend in the list."],
  ])(
    "refuses an email already in the company (%o) with 409 EMAIL_TAKEN",
    async (owner, message) => {
      // Arrange
      inviteRepository.findEmailOwner.mockResolvedValue({ id: 9, ...owner });

      // Act
      const run = service.invite(USERS.admin, BODY, CTX);

      // Assert
      await expect(run).rejects.toMatchObject({ status: 409, errorCode: "EMAIL_TAKEN", message });
      expect(inviteRepository.create).not.toHaveBeenCalled();
    },
  );

  it("refuses an email someone in the company uses as a username", async () => {
    // Arrange
    identities.findTaken.mockResolvedValue({ usernameTaken: true, emailTaken: false });

    // Act
    const run = service.invite(USERS.admin, BODY, CTX);

    // Assert
    await expect(run).rejects.toMatchObject({ status: 409, errorCode: "USERNAME_TAKEN" });
    expect(inviteRepository.create).not.toHaveBeenCalled();
  });

  it.each([
    ["ux_users_company_email", "EMAIL_TAKEN"],
    ["ux_users_company_username_ci", "USERNAME_TAKEN"],
    ["some_other_unique_index", "EMAIL_TAKEN"],
  ])("turns a unique violation on %s (saved meanwhile) into %s", async (constraint, errorCode) => {
    // Arrange
    inviteRepository.create.mockRejectedValue(violation(constraint));

    // Act
    const run = service.invite(USERS.admin, BODY, CTX);

    // Assert
    await expect(run).rejects.toMatchObject({ status: 409, errorCode });
  });

  it("asks a Super Admin to choose a company first", async () => {
    // Act
    const run = service.invite(USERS.superAdmin, { ...BODY, role: "ADMIN" }, CTX);

    // Assert
    await expect(run).rejects.toMatchObject({
      status: 400, errorCode: "COMPANY_REQUIRED", message: "Choose a company first.",
    });
    expect(inviteRepository.findEmailOwner).not.toHaveBeenCalled();
  });
});

describe("invite.service details", () => {
  it("shows the company code and username on the Accept invite page", async () => {
    // Arrange
    inviteRepository.findByTokenHash.mockResolvedValue({
      ...PENDING, firstName: "Nia", lastName: "", inviterName: "Ravi S", managerName: null,
    });

    // Act
    const details = await service.details("a".repeat(43));

    // Assert
    expect(details).toMatchObject({
      email: "new@globex.test",
      companyName: "Globex",
      companyCode: "globex",
      username: "new@globex.test",
    });
  });
});
