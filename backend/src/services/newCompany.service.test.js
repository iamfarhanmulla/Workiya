jest.mock("../repositories/invite.repository");
jest.mock("./companySetup.service");
jest.mock("./invite.service");
jest.mock("./companyModule.service");

const inviteRepository = require("../repositories/invite.repository");
const companySetupService = require("./companySetup.service");
const inviteService = require("./invite.service");
const companyModuleService = require("./companyModule.service");
const AppError = require("../utils/AppError");
const { checkNewCompany, setUp, messageFor } = require("./newCompany.service");

const ACTOR = { id: 1, roleCode: "SUPER_ADMIN", companyId: null };
const CTX = { ip: "10.0.0.9", userAgent: "jest" };
const ADMIN = {
  firstName: "Meera", lastName: "Shah", email: "meera@medilife.test", phoneNumber: "",
};

describe("newCompany.checkNewCompany", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    inviteRepository.findEmailOwner.mockResolvedValue(null);
  });

  it("returns the admin's cleaned details", async () => {
    // Act
    const admin = await checkNewCompany({
      industry: "PHARMA",
      admin: { firstName: "  Meera ", lastName: " Shah", email: " Meera@Medilife.TEST " },
    });

    // Assert
    expect(admin).toEqual(ADMIN);
    expect(inviteRepository.findEmailOwner).toHaveBeenCalledWith("meera@medilife.test");
  });

  it.each([
    [{ industry: "BAKERY", admin: ADMIN }, /Unknown industry/],
    [{}, /first name/],
    [{ admin: { firstName: "Meera" } }, /email/],
    [{ admin: { firstName: "Meera", email: "not-an-email" } }, /email/],
  ])("refuses %p", async (body, message) => {
    // Act
    const error = await checkNewCompany(body).catch((err) => err);

    // Assert
    expect(error).toBeInstanceOf(AppError);
    expect(error.status).toBe(400);
    expect(error.message).toMatch(message);
  });

  it("refuses an admin email someone already uses", async () => {
    // Arrange
    inviteRepository.findEmailOwner.mockResolvedValue({ id: 9, pendingInvite: false });

    // Act
    const error = await checkNewCompany({ admin: ADMIN }).catch((err) => err);

    // Assert
    expect(error)
      .toMatchObject({ status: 409, message: "Someone already uses the admin's email." });
  });
});

describe("newCompany.setUp", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    companySetupService.applyIndustry.mockResolvedValue({});
    inviteService.invite.mockResolvedValue({ id: 40, emailSent: true });
    companyModuleService.startFromPlan.mockResolvedValue({ territory: false });
  });

  it("applies the industry and invites the admin as ADMIN of the new company", async () => {
    // Act
    const result = await setUp(ACTOR, CTX, 5, { industry: "PHARMA", admin: ADMIN });

    // Assert
    expect(result).toEqual({
      industryApplied: true, invite: { added: true, id: 40, emailSent: true },
    });
    expect(companyModuleService.startFromPlan).toHaveBeenCalledWith(
      { ...CTX, companyId: 5, userId: 1 },
      "STARTUP",
    );
    expect(companySetupService.applyIndustry).toHaveBeenCalledWith(
      { ...CTX, companyId: 5, userId: 1 },
      { industry: "PHARMA", features: { territory: false } },
    );
    expect(inviteService.invite).toHaveBeenCalledWith(
      ACTOR,
      { ...ADMIN, role: "ADMIN", companyId: 5 },
      CTX,
    );
  });

  it("starts the company from the chosen plan", async () => {
    // Act
    await setUp(ACTOR, CTX, 5, { industry: "PHARMA", admin: ADMIN, plan: "ENTERPRISE" });

    // Assert
    expect(companyModuleService.startFromPlan).toHaveBeenCalledWith(
      expect.objectContaining({ companyId: 5 }),
      "ENTERPRISE",
    );
  });

  it("still sets up the industry when the plan's modules cannot be saved", async () => {
    // Arrange
    companyModuleService.startFromPlan.mockRejectedValue(new Error("boom"));

    // Act
    const result = await setUp(ACTOR, CTX, 5, { industry: "PHARMA", admin: ADMIN });

    // Assert
    expect(result.industryApplied).toBe(true);
    expect(companySetupService.applyIndustry.mock.calls[0][1])
      .toEqual({ industry: "PHARMA", features: {} });
  });

  it("skips the industry when none was chosen", async () => {
    // Act
    const result = await setUp(ACTOR, CTX, 5, { admin: ADMIN });

    // Assert
    expect(result.industryApplied).toBeNull();
    expect(companySetupService.applyIndustry).not.toHaveBeenCalled();
  });

  it("still invites the admin when the industry setup fails, and reports both", async () => {
    // Arrange
    companySetupService.applyIndustry.mockRejectedValue(new Error("boom"));
    inviteService.invite.mockRejectedValue(new AppError(409, "CONFLICT", "Email taken."));

    // Act
    const result = await setUp(ACTOR, CTX, 5, { industry: "FMCG", admin: ADMIN });

    // Assert
    expect(result).toEqual({
      industryApplied: false, invite: { added: false, problem: "Email taken." },
    });
  });

  it("hides the text of an unexpected invite error", async () => {
    // Arrange
    inviteService.invite.mockRejectedValue(new Error("socket hang up"));

    // Act
    const result = await setUp(ACTOR, CTX, 5, { admin: ADMIN });

    // Assert
    expect(result.invite).toEqual({ added: false, problem: null });
  });
});

describe("newCompany.messageFor", () => {
  it.each([
    [{ industryApplied: true, invite: { added: true, emailSent: true } },
      "Company created with the industry setup. An invite to set a password was sent to "
        + "meera@medilife.test."],
    [{ industryApplied: null, invite: { added: true, emailSent: false } },
      "Company created. The admin was added, but the invite email could not be sent; "
        + "use Resend in the Users list."],
    [{ industryApplied: false, invite: { added: false, problem: "Email taken." } },
      "Company created. The industry setup could not be applied; apply it in Settings → "
        + "Industry & features. The company admin could not be added (Email taken.); "
        + "add them from the Users page."],
    [{ industryApplied: null, invite: { added: false, problem: null } },
      "Company created. The company admin could not be added; add them from the Users page."],
  ])("says what happened %#", (result, message) => {
    // Act / Assert
    expect(messageFor(result, ADMIN)).toBe(message);
  });
});
