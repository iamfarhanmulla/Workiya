import {
  calendarWeeks, cellLabel, firstSelected, markLabel, monthLabel, shiftMonth,
} from "./attendanceModel";

const dates = (count, from = 1) => Array.from({ length: count }, (_, i) => ({
  date: `2026-12-${String(from + i).padStart(2, "0")}`,
  weekOff: false,
  future: false,
  today: false,
}));

describe("attendanceModel", () => {
  it("lays a month out in Sunday-first weeks", () => {
    // Arrange (1 December 2026 is a Tuesday)
    const month = dates(31);

    // Act
    const weeks = calendarWeeks(month);

    // Assert
    expect(weeks).toHaveLength(5);
    expect(weeks[0].slice(0, 2)).toEqual([null, null]);
    expect(weeks[0][2].date).toBe("2026-12-01");
    expect(weeks[4].filter(Boolean).at(-1).date).toBe("2026-12-31");
    expect(weeks[4].at(-1)).toBeNull();
    expect(calendarWeeks([])).toEqual([]);
  });

  it("moves between months and names them", () => {
    // Arrange / Act / Assert
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(monthLabel("2026-12")).toBe("December 2026");
  });

  it("describes a day cell for screen readers", () => {
    // Arrange
    const fmt = (d) => `F:${d}`;
    const cell = { date: "2026-12-15", today: true, weekOff: false };

    // Act / Assert
    expect(cellLabel(cell, { mark: "P", late: true }, fmt))
      .toBe("F:2026-12-15 · today · Present · late start");
    expect(cellLabel({ ...cell, today: false, weekOff: true }, null, fmt))
      .toBe("F:2026-12-15 · week off");
    expect(markLabel("HALF")).toBe("Half day");
    expect(markLabel(null)).toBeNull();
  });

  it("selects today first, else the last marked day", () => {
    // Arrange
    const withToday = { dates: [...dates(2), { date: "2026-12-03", today: true }], marks: [] };
    const past = {
      dates: dates(3),
      marks: [{ date: "2026-12-01", mark: "P" }, { date: "2026-12-02", mark: "WO" }],
    };

    // Act / Assert
    expect(firstSelected(withToday)).toBe("2026-12-03");
    expect(firstSelected(past)).toBe("2026-12-01");
    expect(firstSelected({ dates: dates(1), marks: [] })).toBeNull();
  });
});
