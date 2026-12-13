jest.mock("../repositories/system.repository");
jest.mock("./audit.service");

const systemRepository = require("../repositories/system.repository");
const auditService = require("./audit.service");
const { hashRefreshToken } = require("./token.service");
const service = require("./authSessions.service");

const SUPER = { id: 1, companyId: null, roleCode: "SUPER_ADMIN" };

beforeEach(() => jest.resetAllMocks());

describe("authSessions", () => {
  it("lists the person's sessions, marking this browser", async () => {
    // Arrange
    systemRepository.sessions.mockResolvedValue([{ id: 3, current: true }]);

    // Act
    const list = await service.list(SUPER, "rt-cookie");

    // Assert
    expect(list).toEqual([{ id: 3, current: true }]);
    expect(systemRepository.sessions).toHaveBeenCalledWith(1, hashRefreshToken("rt-cookie"));
  });

  it("signs out everywhere else and logs how many ended", async () => {
    // Arrange
    systemRepository.revokeOtherSessions.mockResolvedValue(2);

    // Act
    const ended = await service.revokeOthers(SUPER, undefined, {
      ip: "10.0.0.1", userAgent: "jest",
    });

    // Assert
    expect(ended).toBe(2);
    expect(systemRepository.revokeOtherSessions).toHaveBeenCalledWith(1, null);
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "AUTH_SESSIONS_REVOKED", entityId: 1, newValue: { ended: 2 }, companyId: null,
    }));
  });

  it("refuses while viewing as an admin", async () => {
    // Arrange
    const viewing = { id: 10, viewAs: { actorId: 1 } };

    // Act / Assert
    await expect(service.list(viewing, "x")).rejects.toMatchObject({ status: 403 });
    await expect(service.revokeOthers(viewing, "x", {})).rejects.toMatchObject({ status: 403 });
    expect(systemRepository.sessions).not.toHaveBeenCalled();
  });
});
