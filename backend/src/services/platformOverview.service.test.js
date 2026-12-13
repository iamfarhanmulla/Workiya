jest.mock("../repositories/platform.repository");
jest.mock("../repositories/auditLog.repository");

const platformRepository = require("../repositories/platform.repository");
const auditLogRepository = require("../repositories/auditLog.repository");
const service = require("./platformOverview.service");

const TOTALS = {
  activeCompanies: 12,
  inactiveCompanies: 1,
  newCompanies: 2,
  users: 486,
  activeUsers: 392,
  visitsThisMonth: 112,
  visitsLastMonth: 100,
  pendingInvites: 23,
  expiredInvites: 5,
  failedEmails: 2,
};

beforeEach(() => {
  platformRepository.totals.mockResolvedValue(TOTALS);
  platformRepository.weeklyVisits.mockResolvedValue([
    {
      weekStart: new Date("2026-12-07"), label: "W50", visits: 40, extra: 1,
    },
  ]);
  auditLogRepository.search.mockResolvedValue([{
    id: "5",
    eventType: "COMPANY_CREATED",
    entityType: "Company",
    actorId: 1,
    actorName: "Super Admin",
  }]);
});

describe("platformOverview.overview", () => {
  it("adds the change in visits, eight weeks and the latest platform changes", async () => {
    // Act
    const result = await service.overview();

    // Assert
    expect(result.totals).toEqual({ ...TOTALS, visitsChange: 12 });
    expect(platformRepository.weeklyVisits).toHaveBeenCalledWith(8);
    expect(result.weekly)
      .toEqual([{ weekStart: new Date("2026-12-07"), label: "W50", visits: 40 }]);
    expect(auditLogRepository.search).toHaveBeenCalledWith(
      { eventTypes: [...service.RECENT_EVENTS] },
      { limit: 6, offset: 0 },
    );
    expect(result.recent[0]).toMatchObject({
      id: 5, eventType: "COMPANY_CREATED", actor: { name: "Super Admin" },
    });
  });

  it("has no change when last month had no visits", async () => {
    // Arrange
    platformRepository.totals.mockResolvedValue({ ...TOTALS, visitsLastMonth: 0 });

    // Act / Assert
    expect((await service.overview()).totals.visitsChange).toBeNull();
  });
});
