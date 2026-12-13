jest.mock("../repositories/viewAs.repository");
jest.mock("../repositories/adminUser.repository");
jest.mock("./audit.service");

const viewAsRepository = require("../repositories/viewAs.repository");
const adminUsers = require("../repositories/adminUser.repository");
const auditService = require("./audit.service");
const { verifyViewAsToken } = require("./token.service");
const service = require("./viewAs.service");

const SUPER = { id: 1, roleCode: "SUPER_ADMIN" };
const CTX = { ip: "10.0.0.1", userAgent: "jest" };

beforeEach(() => {
  jest.resetAllMocks();
  viewAsRepository.findJoinedAdmin.mockResolvedValue({
    id: 10, roleId: 2, name: "Meera Rao", companyName: "Medilife",
  });
  adminUsers.auditSnapshot.mockResolvedValue({ firstName: "Farhan", lastName: "M." });
});

describe("viewAs.start", () => {
  it("gives a 30-minute view of the company's admin and logs the reason", async () => {
    // Act
    const result = await service.start(SUPER, 2, "  Helping with the import ", CTX);

    // Assert
    expect(result.maxAgeMs).toBe(30 * 60 * 1000);
    const claims = verifyViewAsToken(result.token);
    expect(claims).toMatchObject({
      sub: "10",
      cid: 2,
      rid: 2,
      role: "ADMIN",
      act: 1,
      an: "Farhan M.",
      un: "Meera Rao",
      cn: "Medilife",
      rsn: "Helping with the import",
    });
    expect(claims.exp - claims.iat).toBe(1800);
    expect(result.view).toMatchObject({ adminName: "Meera Rao", companyName: "Medilife" });
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "VIEW_AS_STARTED",
      entityType: "User",
      entityId: 10,
      companyId: 2,
      performedBy: 1,
      newValue: expect.objectContaining({ reason: "Helping with the import", minutes: 30 }),
      ipAddress: "10.0.0.1",
    }));
  });

  it("refuses a company whose admin has not joined", async () => {
    // Arrange
    viewAsRepository.findJoinedAdmin.mockResolvedValue(null);

    // Act
    const error = await service.start(SUPER, 3, "Just checking", CTX).catch((e) => e);

    // Assert
    expect(error).toMatchObject({ status: 409 });
    expect(auditService.log).not.toHaveBeenCalled();
  });

  it("names the viewer by email or as Super Admin when it has no name", async () => {
    // Arrange
    adminUsers.auditSnapshot.mockResolvedValueOnce({ email: "ops@workiya.test" })
      .mockResolvedValueOnce(null);

    // Act
    const byEmail = await service.start(SUPER, 2, "Check one", CTX);
    const unnamed = await service.start(SUPER, 2, "Check two", CTX);

    // Assert
    expect(byEmail.view.actorName).toBe("ops@workiya.test");
    expect(unnamed.view.actorName).toBe("Super Admin");
  });
});

describe("viewAs.end", () => {
  it("logs the end of a view", async () => {
    // Act
    const ended = await service.end({
      id: 10, companyId: 2, viewAs: { actorId: 1, adminName: "Meera Rao" },
    }, "exit", CTX);

    // Assert
    expect(ended).toBe(true);
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "VIEW_AS_ENDED", performedBy: 1, newValue: { admin: "Meera Rao", how: "exit" },
    }));
  });

  it("does nothing outside a view", async () => {
    // Act / Assert
    expect(await service.end({ id: 1 }, "exit", CTX)).toBe(false);
    expect(auditService.log).not.toHaveBeenCalled();
  });
});
