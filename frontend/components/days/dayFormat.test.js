import {
  dateKey, monthOptions, personSub, rangeDates, sentLabel, shiftDays,
} from "./dayFormat";

const TODAY = new Date(2026, 11, 17, 15, 0);

describe("dayFormat", () => {
  it("writes local dates and moves them by days", () => {
    // Act / Assert
    expect(dateKey(TODAY)).toBe("2026-12-17");
    expect(dateKey(shiftDays(TODAY, -17))).toBe("2026-11-30");
  });

  it("turns range presets into dates", () => {
    // Act / Assert
    expect(rangeDates("7d", TODAY)).toEqual({ dateFrom: "2026-12-11", dateTo: "2026-12-17" });
    expect(rangeDates("month", TODAY)).toEqual({ dateFrom: "2026-12-01", dateTo: "2026-12-17" });
    expect(rangeDates("lastMonth", TODAY))
      .toEqual({ dateFrom: "2026-11-01", dateTo: "2026-11-30" });
    expect(rangeDates("any", TODAY)).toEqual({});
  });

  it("says today, yesterday or the date for a sent time", () => {
    // Arrange
    const today = new Date(2026, 11, 17, 18, 42).toISOString();
    const yesterday = new Date(2026, 11, 16, 21, 58).toISOString();
    const older = new Date(2026, 11, 14, 9, 10).toISOString();

    // Act / Assert
    expect(sentLabel(today, TODAY)).toMatch(/^Today, 6:42\s?pm$/);
    expect(sentLabel(yesterday, TODAY)).toMatch(/^Yesterday, 9:58\s?pm$/);
    expect(sentLabel(older, TODAY)).toMatch(/^14 Dec, 9:10\s?am$/);
    expect(sentLabel(null)).toBe("—");
  });

  it("joins designation and branch, and lists the last months", () => {
    // Act
    const months = monthOptions(TODAY, 3);

    // Assert
    expect(personSub({ designation: "TBM", branch: "Thane" })).toBe("TBM · Thane");
    expect(personSub({ designation: null, branch: null })).toBeNull();
    expect(months.map((m) => m.value)).toEqual(["2026-12", "2026-11", "2026-10"]);
    expect(months[0].label).toBe("December 2026");
  });
});
