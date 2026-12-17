jest.mock("../repositories/userIdentity.repository");

const identities = require("../repositories/userIdentity.repository");
const AppError = require("../utils/AppError");
const uniqueness = require("./userUniqueness");

const FREE = { usernameTaken: false, emailTaken: false };

beforeEach(() => {
  jest.clearAllMocks();
  identities.findTaken.mockResolvedValue(FREE);
});

describe("userUniqueness.assertAvailable", () => {
  it("passes when the username and email are free in the company", async () => {
    // Act
    await uniqueness.assertAvailable({
      companyId: 2, username: " asha ", email: " asha@globex.test ", excludeUserId: 7,
    });

    // Assert
    expect(identities.findTaken).toHaveBeenCalledWith({
      companyId: 2, username: "asha", email: "asha@globex.test", excludeUserId: 7,
    });
  });

  it.each([
    [{ usernameTaken: true, emailTaken: true }, "USERNAME_TAKEN",
      "This username is already used in this company."],
    [{ usernameTaken: false, emailTaken: true }, "EMAIL_TAKEN",
      "This email is already used in this company."],
  ])("refuses %o with 409", async (taken, errorCode, message) => {
    // Arrange
    identities.findTaken.mockResolvedValue(taken);

    // Act
    const run = uniqueness.assertAvailable({ companyId: 2, username: "a", email: "a@b.co" });

    // Assert
    await expect(run).rejects.toMatchObject({ status: 409, errorCode, message });
  });

  it("checks company-less (Super Admin) accounts as their own group", async () => {
    // Act
    await uniqueness.assertAvailable({ username: "owner" });

    // Assert
    expect(identities.findTaken).toHaveBeenCalledWith({
      companyId: null, username: "owner", email: null, excludeUserId: null,
    });
  });

  it("asks nothing when both values are blank", async () => {
    // Act
    await uniqueness.assertAvailable({ companyId: 2, username: "  ", email: undefined });

    // Assert
    expect(identities.findTaken).not.toHaveBeenCalled();
  });
});

describe("userUniqueness.fromUniqueViolation / knownError", () => {
  const violation = (constraint) => Object.assign(new Error("dup"), { code: "23505", constraint });

  it.each([
    ["ux_users_company_username", "USERNAME_TAKEN"],
    ["ux_users_company_username_ci", "USERNAME_TAKEN"],
    ["ux_users_platform_username", "USERNAME_TAKEN"],
    ["ux_users_company_email", "EMAIL_TAKEN"],
    ["ux_users_platform_email", "EMAIL_TAKEN"],
  ])("maps %s to %s", (constraint, errorCode) => {
    // Act
    const err = uniqueness.fromUniqueViolation(violation(constraint));

    // Assert
    expect(err).toBeInstanceOf(AppError);
    expect(err).toMatchObject({ status: 409, errorCode });
  });

  it.each([
    ["another unique index", violation("ux_companies_key")],
    ["a non-unique error", Object.assign(new Error("fk"), { code: "23503" })],
    ["nothing", undefined],
  ])("ignores %s", (_label, err) => {
    // Act / Assert
    expect(uniqueness.fromUniqueViolation(err)).toBeNull();
    expect(uniqueness.knownError(err)).toBeNull();
  });

  it("passes any AppError through as known", () => {
    // Arrange
    const err = new AppError(409, "PLAN_LIMIT_REACHED", "Full.");

    // Act / Assert
    expect(uniqueness.knownError(err)).toBe(err);
  });
});

describe("userUniqueness.defaultUsername", () => {
  it("uses the email's local part when it is free in the company", async () => {
    // Act
    const username = await uniqueness.defaultUsername(2, "john@globex.test");

    // Assert
    expect(username).toBe("john");
    expect(identities.findTaken).toHaveBeenCalledWith({
      companyId: 2, username: "john", email: null, excludeUserId: null,
    });
  });

  it("falls back to the whole email when the local part is taken", async () => {
    // Arrange
    identities.findTaken.mockResolvedValue({ usernameTaken: true, emailTaken: false });

    // Act
    const username = await uniqueness.defaultUsername(2, "john@globex.test");

    // Assert
    expect(username).toBe("john@globex.test");
  });

  it("keeps a value without an @ as it is", async () => {
    // Act
    const username = await uniqueness.defaultUsername(2, "plain");

    // Assert
    expect(username).toBe("plain");
    expect(identities.findTaken).not.toHaveBeenCalled();
  });
});
