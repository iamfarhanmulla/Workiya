import {
  changePct, completedPerDay, daysRange, expectedByNow, lastMonthToDate,
  monthRange, nextDaysRange, nextUp, workingDays,
} from "./myDayStats";

// Wednesday 16 December 2026, 11:00 local time.
const NOW = new Date(2026, 11, 16, 11, 0);
const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString();

describe("myDayStats", () => {
  it("builds month, last-month-to-date and next-7-days ranges from local days", () => {
    // Arrange
    const endOfMarch = new Date(2026, 2, 31, 10, 0);

    // Act
    const month = monthRange(NOW);
    const prev = lastMonthToDate(NOW);
    const clamped = lastMonthToDate(endOfMarch);
    const next = nextDaysRange(NOW, 7);

    // Assert
    expect(month).toEqual({
      dateFrom: new Date(2026, 11, 1).toISOString(),
      dateTo: new Date(new Date(2027, 0, 1).getTime() - 1).toISOString(),
    });
    expect(prev.dateFrom).toBe(new Date(2026, 10, 1).toISOString());
    expect(prev.dateTo).toBe(new Date(new Date(2026, 10, 17).getTime() - 1).toISOString());
    expect(clamped.dateTo).toBe(new Date(new Date(2026, 2, 1).getTime() - 1).toISOString());
    expect(next.dateFrom).toBe(new Date(2026, 11, 17).toISOString());
    expect(next.dateTo).toBe(new Date(new Date(2026, 11, 24).getTime() - 1).toISOString());
  });

  it("counts completed activities on the last five working days, skipping Sunday", () => {
    // Arrange
    const days = workingDays(NOW, 5);
    const items = [
      { status: "Completed", dueAtUtc: at(16, 9) },
      { status: "Completed", dueAtUtc: at(16, 10) },
      { status: "Pending", dueAtUtc: at(16, 12) },
      { status: "Completed", dueAtUtc: at(14, 10) },
      { status: "Completed", dueAtUtc: at(11, 10) },
      { status: "Completed", dueAtUtc: at(10, 10) },
    ];

    // Act
    const bars = completedPerDay(items, days, NOW);

    // Assert
    expect(days.map((d) => d.getDate())).toEqual([11, 12, 14, 15, 16]);
    expect(daysRange(days).dateFrom).toBe(new Date(2026, 11, 11).toISOString());
    expect(bars.map((b) => b.value)).toEqual([1, 0, 1, 0, 2]);
    expect(bars[4].label).toBe("Today");
    expect(bars[0].label).toBe("Fri");
  });

  it("finds the next open activity and where the day should be by now", () => {
    // Arrange
    const items = [
      { id: 1, status: "Completed", dueAtUtc: at(16, 9) },
      { id: 2, status: "Missed", dueAtUtc: at(16, 10) },
      { id: 3, status: "Pending", dueAtUtc: at(16, 15) },
      { id: 4, status: "InProgress", dueAtUtc: at(16, 12) },
      { id: 5, status: "Cancelled", dueAtUtc: at(16, 8) },
    ];

    // Act
    const next = nextUp(items);
    const expected = expectedByNow(items, NOW);

    // Assert
    expect(next.id).toBe(4);
    expect(expected).toBe(50);
    expect(expectedByNow([], NOW)).toBe(0);
    expect(nextUp([{ id: 9, status: "Completed", dueAtUtc: at(16, 9) }])).toBeNull();
  });

  it("gives a percentage change only when there is something to compare with", () => {
    // Arrange
    const pairs = [[168, 150], [5, 10], [4, 0]];

    // Act
    const changes = pairs.map(([a, b]) => changePct(a, b));

    // Assert
    expect(changes).toEqual([12, -50, null]);
  });
});
