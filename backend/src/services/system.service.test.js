jest.mock("../repositories/system.repository");
jest.mock("./audit.service");

const systemRepository = require("../repositories/system.repository");
const auditService = require("./audit.service");
const service = require("./system.service");

const NOW = new Date("2026-12-14T10:00:00Z");
const hoursAgo = (n) => new Date(NOW.getTime() - n * 60 * 60 * 1000);

beforeEach(() => {
  jest.resetAllMocks();
  systemRepository.pingMs.mockResolvedValue(12);
  systemRepository.healthNumbers
    .mockResolvedValue({ emailsFailed24h: 0, nightlyLastRun: hoursAgo(3) });
});

describe("system.health", () => {
  it("is all green when everything works", async () => {
    // Act / Assert
    expect(await service.health(NOW)).toEqual({
      api: { state: "OK" },
      database: { state: "OK", ms: 12 },
      emails: { state: "OK", failed24h: 0 },
      nightly: { state: "OK", lastRun: hoursAgo(3) },
    });
  });

  it("warns about a slow database, failed emails and a late nightly job", async () => {
    // Arrange
    systemRepository.pingMs.mockResolvedValue(900);
    systemRepository.healthNumbers.mockResolvedValue({ emailsFailed24h: 2, nightlyLastRun: null });

    // Act
    const result = await service.health(NOW);

    // Assert
    expect(result.database.state).toBe("WARN");
    expect(result.emails).toEqual({ state: "WARN", failed24h: 2 });
    expect(result.nightly).toEqual({ state: "WARN", lastRun: null });
  });

  it("shows the database as down when it does not answer", async () => {
    // Arrange
    systemRepository.pingMs.mockRejectedValue(new Error("down"));

    // Act
    const result = await service.health(NOW);

    // Assert
    expect(result.database).toEqual({ state: "DOWN", ms: null });
    expect(systemRepository.healthNumbers).not.toHaveBeenCalled();
  });

  it("uses the current time when none is given", async () => {
    // Arrange
    systemRepository.healthNumbers
      .mockResolvedValue({ emailsFailed24h: 0, nightlyLastRun: new Date() });

    // Act / Assert
    expect((await service.health()).nightly.state).toBe("OK");
  });
});

describe("system security and unlock", () => {
  it("lists failed sign-ins and locked accounts, and passes failed emails through", async () => {
    // Arrange
    systemRepository.failedSignIns.mockResolvedValue([{ userId: 4, attempts: 5 }]);
    systemRepository.lockedAccounts.mockResolvedValue([{ userId: 4 }]);
    systemRepository.failedEmails.mockResolvedValue([{ id: 1 }]);

    // Act / Assert
    expect(await service.security()).toEqual({
      failedSignIns: [{ userId: 4, attempts: 5 }], lockedAccounts: [{ userId: 4 }],
    });
    expect(await service.failedEmails()).toEqual([{ id: 1 }]);
  });

  it("unlocks an account and logs it", async () => {
    // Arrange
    systemRepository.unlock.mockResolvedValue(true);

    // Act
    await service.unlock({ userId: 1, ip: "10.0.0.1", userAgent: "jest" }, 4);

    // Assert
    expect(systemRepository.unlock).toHaveBeenCalledWith(4, 1);
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "USER_UNLOCKED", entityId: 4, performedBy: 1,
    }));
  });

  it("answers 404 for an account that is not locked", async () => {
    // Arrange
    systemRepository.unlock.mockResolvedValue(false);

    // Act / Assert
    await expect(service.unlock({ userId: 1 }, 4)).rejects.toMatchObject({ status: 404 });
    expect(auditService.log).not.toHaveBeenCalled();
  });
});
