const {
  localDate, localMinutes, timeToMinutes, shortTime, addDays, daysBetween, dayOfWeek,
  monthDates, minutesBetween,
} = require("./dayClock");

describe("dayClock", () => {
  it.each([
    // 2026-12-16 20:00 UTC is already the 17th in India (+05:30) but still the 16th in New York.
    ["2026-12-16T20:00:00Z", "Asia/Kolkata", "2026-12-17", 90],
    ["2026-12-16T20:00:00Z", "America/New_York", "2026-12-16", 900],
    ["2026-12-17T04:59:00Z", "Asia/Kolkata", "2026-12-17", 629],
    ["2026-07-01T12:00:00Z", "America/New_York", "2026-07-01", 480],
  ])("reads %s in %s as %s, minute %i", (instant, zone, date, minutes) => {
    // Act / Assert
    expect(localDate(instant, zone)).toBe(date);
    expect(localMinutes(new Date(instant), zone)).toBe(minutes);
  });

  it("returns null for a missing instant", () => {
    // Act / Assert
    expect(localDate(null, "Asia/Kolkata")).toBeNull();
    expect(localMinutes(undefined, "Asia/Kolkata")).toBeNull();
  });

  it("converts times and dates", () => {
    // Act / Assert
    expect(timeToMinutes("10:30")).toBe(630);
    expect(timeToMinutes("23:59:00")).toBe(1439);
    expect(shortTime("09:05:00")).toBe("09:05");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-12-15", "2026-12-17")).toBe(2);
    expect(daysBetween("2026-12-17", "2026-12-15")).toBe(-2);
    expect(dayOfWeek("2026-12-20")).toBe(0);
    expect(dayOfWeek("2026-12-19")).toBe(6);
  });

  it("lists every date of a month, leap years included", () => {
    // Act
    const feb = monthDates("2028-02");
    const dec = monthDates("2026-12");

    // Assert
    expect(feb).toHaveLength(29);
    expect(dec[0]).toBe("2026-12-01");
    expect(dec[dec.length - 1]).toBe("2026-12-31");
  });

  it("counts whole minutes between two instants, never negative", () => {
    // Act / Assert
    expect(minutesBetween("2026-12-17T04:00:00Z", "2026-12-17T11:30:20Z")).toBe(450);
    expect(minutesBetween("2026-12-17T04:00:00Z", "2026-12-17T03:00:00Z")).toBe(0);
    expect(minutesBetween(null, "2026-12-17T03:00:00Z")).toBeNull();
  });
});
