const cal = require("./tourCalendar");

describe("tourCalendar", () => {
  it("moves between months and finds their first and last days", () => {
    // Act / Assert
    expect(cal.addMonths("2026-12", 1)).toBe("2027-01");
    expect(cal.addMonths("2027-01", -1)).toBe("2026-12");
    expect(cal.monthOf("2027-02-14")).toBe("2027-02");
    expect(cal.firstOf("2027-02")).toBe("2027-02-01");
    expect(cal.lastOf("2028-02")).toBe("2028-02-29");
    expect(cal.dowOf("2027-01-03")).toBe(0);
    expect(cal.daysBetween("2026-12-20", "2026-12-25")).toBe(5);
  });

  it("matches the same weekday of the same week of another month", () => {
    // Act / Assert
    expect(cal.weekOfMonth("2027-01-04")).toBe(1);
    expect(cal.weekOfMonth("2027-01-29")).toBe(5);
    expect(cal.sameWeekdayIn("2026-12", "2027-01-04")).toBe("2026-12-07");
    expect(cal.sameWeekdayIn("2026-12", "2027-01-11")).toBe("2026-12-14");
    expect(cal.sameWeekdayIn("2027-02", "2027-01-29")).toBeNull();
  });

  it("lists every date with week off, past and today", () => {
    // Act
    const dates = cal.monthDates("2027-01", { today: "2027-01-02", weekOff: [0] });

    // Assert
    expect(dates).toHaveLength(31);
    expect(dates[0]).toEqual({
      date: "2027-01-01", dow: 5, weekOff: false, past: true, today: false,
    });
    expect(dates[1].today).toBe(true);
    expect(dates[2]).toMatchObject({ date: "2027-01-03", weekOff: true, past: false });
    expect(cal.monthDates("2027-02", { today: "2027-01-01" })).toHaveLength(28);
  });

  it("works out the deadline and which months can be planned", () => {
    // Act / Assert
    expect(cal.deadlineOf("2027-01", 5)).toBe("2026-12-05");
    expect(cal.monthState("2026-11", "2026-12-18")).toBe("CLOSED");
    expect(cal.monthState("2026-12", "2026-12-18")).toBe("OPEN");
    expect(cal.monthState("2027-02", "2026-12-18")).toBe("OPEN");
    expect(cal.monthState("2027-03", "2026-12-18")).toBe("TOO_FAR");
  });
});
