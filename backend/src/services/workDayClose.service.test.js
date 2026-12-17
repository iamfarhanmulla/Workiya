/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
jest.mock("../repositories/workDayClose.repository");
jest.mock("../repositories/workDayVisits.repository");
jest.mock("./audit.service", () => ({ log: jest.fn().mockResolvedValue(undefined) }));

const closeRepository = require("../repositories/workDayClose.repository");
const visitsRepository = require("../repositories/workDayVisits.repository");
const audit = require("./audit.service");
const service = require("./workDayClose.service");

function closedDay(id, companyId, overrides = {}) {
  return {
    id,
    company_id: companyId,
    user_id: 30,
    start_latitude: 19.0,
    start_longitude: 72.8,
    km_rule: true,
    ...overrides,
  };
}

beforeEach(() => {
  closeRepository.closeStale.mockResolvedValue([]);
  visitsRepository.checkInPoints.mockResolvedValue([]);
});

describe("workDayClose.service", () => {
  it("closes stale days of every company, fills km and audits once per company", async () => {
    // Arrange
    closeRepository.closeStale.mockResolvedValue([
      closedDay(1, 2), closedDay(2, 2, { km_rule: false }), closedDay(3, 4, { start_latitude: null }),
    ]);
    visitsRepository.checkInPoints.mockImplementation(async (companyId) => (companyId === 2
      ? [{
        day_id: 1, at: "2026-12-16T05:00:00Z", latitude: 19.01, longitude: 72.8,
      }]
      : []));

    // Act
    const result = await service.autoCloseAll({ ipAddress: "1.2.3.4", userAgent: "cron" });

    // Assert
    expect(result).toEqual({ closed: 3, companies: 2 });
    expect(closeRepository.closeStale).toHaveBeenCalledWith({
      companyId: null, userId: null, defaultCloseAt: "23:59",
    });
    expect(visitsRepository.checkInPoints).toHaveBeenCalledWith(2, [1]);
    expect(closeRepository.setKmAuto).toHaveBeenCalledWith(2, [{ id: 1, km: 1.1 }]);
    expect(closeRepository.setKmAuto).toHaveBeenCalledWith(4, []);
    expect(audit.log).toHaveBeenCalledTimes(2);
    expect(audit.log).toHaveBeenCalledWith({
      eventType: "DAY_AUTO_CLOSED",
      entityType: "WorkDay",
      entityId: null,
      companyId: 2,
      performedBy: null,
      newValue: { count: 2, dayIds: [1, 2] },
      ipAddress: "1.2.3.4",
      userAgent: "cron",
    });
  });

  it("closes one person's days when they open their day, and nothing to do is fine", async () => {
    // Act
    const result = await service.closeStaleForUser(2, 30);
    const defaults = await service.closeStale();

    // Assert
    expect(closeRepository.closeStale).toHaveBeenNthCalledWith(1, {
      companyId: 2, userId: 30, defaultCloseAt: "23:59",
    });
    expect(result).toEqual({ closed: 0, companies: 0 });
    expect(defaults).toEqual({ closed: 0, companies: 0 });
    expect(audit.log).not.toHaveBeenCalled();
  });

  it("writes null request details when there are none", async () => {
    // Arrange
    closeRepository.closeStale.mockResolvedValue([closedDay(1, 2)]);

    // Act
    await service.autoCloseAll();

    // Assert
    expect(audit.log.mock.calls[0][0]).toMatchObject({ ipAddress: null, userAgent: null });
  });
});
