/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
const {
  MARKS, isWeekOff, markFor, monthColumns, totalsOf, startMinutes, countsFrom,
} = require("./attendanceMarks");
const { DEFAULT_RULES } = require("../constants/dayRules");

const TODAY = "2026-12-17"; // a Thursday
const CTX = { today: TODAY, rules: { ...DEFAULT_RULES }, timeZone: "Asia/Kolkata" };

// A day started 09:00 IST, `hours` long.
function sentDay(date, hours, overrides = {}) {
  const start = new Date(`${date}T03:30:00Z`);
  return {
    id: 7,
    workDate: date,
    status: "APPROVED",
    countsAs: "PRESENT",
    startedAt: start.toISOString(),
    endedAt: new Date(start.getTime() + hours * 3600000).toISOString(),
    dayTypeName: "Field work",
    ...overrides,
  };
}

describe("attendance marks", () => {
  it.each([
    ["a full day", sentDay("2026-12-15", 7), MARKS.PRESENT],
    ["just under a full day", sentDay("2026-12-15", 6.99), MARKS.HALF],
    ["exactly half a day", sentDay("2026-12-15", 4), MARKS.HALF],
    ["under half a day", sentDay("2026-12-15", 3.9), MARKS.ABSENT],
    ["a sent-back day", sentDay("2026-12-15", 8, { status: "SENT_BACK" }), MARKS.PRESENT],
    ["a day never sent", sentDay("2026-12-15", 8, { status: "AUTO_CLOSED" }), MARKS.ABSENT],
    ["leave", sentDay("2026-12-15", 0, { countsAs: "LEAVE", status: "SUBMITTED" }), MARKS.LEAVE],
    ["holiday", sentDay("2026-12-15", 0, { countsAs: "HOLIDAY" }), MARKS.HOLIDAY],
    ["work on a week off", sentDay("2026-12-13", 8), MARKS.PRESENT],
  ])("marks %s", (_name, day, mark) => {
    // Act / Assert
    expect(markFor(day.workDate, day, CTX).mark).toBe(mark);
  });

  it("marks today open as TODAY and today not started as nothing yet", () => {
    // Arrange
    const open = sentDay(TODAY, 0, { status: "IN_PROGRESS", endedAt: null });

    // Act / Assert
    expect(markFor(TODAY, open, CTX)).toMatchObject({ mark: "TODAY", dayId: 7, status: "IN_PROGRESS" });
    expect(markFor(TODAY, null, CTX).mark).toBeNull();
  });

  it("marks a past working date without a day as absent, a week off as WO, future as null", () => {
    // Act / Assert
    expect(markFor("2026-12-16", null, CTX)).toEqual({
      date: "2026-12-16",
      mark: "A",
      late: false,
      dayId: null,
      startedAt: null,
      endedAt: null,
      workedMinutes: null,
      dayType: null,
      status: null,
    });
    expect(markFor("2026-12-13", null, CTX).mark).toBe(MARKS.WEEK_OFF);
    expect(markFor("2026-12-18", null, CTX).mark).toBeNull();
    expect(markFor("2026-12-20", null, CTX).mark).toBeNull();
  });

  it("follows the company's week off and late start", () => {
    // Arrange
    const ctx = { ...CTX, rules: { ...CTX.rules, weekOff: [5, 6], lateAfter: "08:30" } };
    const day = sentDay("2026-12-15", 8);

    // Act
    const mark = markFor(day.workDate, day, ctx);

    // Assert
    expect(isWeekOff("2026-12-19", ctx.rules)).toBe(true);
    expect(isWeekOff("2026-12-13", ctx.rules)).toBe(false);
    expect(markFor("2026-12-13", null, ctx).mark).toBe("A");
    expect(mark).toMatchObject({
      mark: "P",
      late: true,
      workedMinutes: 480,
      dayType: "Field work",
      startedAt: "2026-12-15T03:30:00.000Z",
    });
  });

  it("lists the month's columns and totals a row", () => {
    // Act
    const columns = monthColumns("2026-12", CTX);
    const totals = totalsOf([
      { mark: "P", late: true }, { mark: "P", late: false }, { mark: "HALF", late: true },
      { mark: "L", late: false }, { mark: "A", late: false }, { mark: "WO" }, { mark: null },
    ]);

    // Assert
    expect(columns).toHaveLength(31);
    expect(columns[12]).toEqual({
      date: "2026-12-13", dow: 0, weekOff: true, future: false, today: false,
    });
    expect(columns[16]).toMatchObject({ date: TODAY, today: true, future: false });
    expect(columns[17]).toMatchObject({ future: true });
    expect(totals).toEqual({
      present: 2, half: 1, leave: 1, absent: 1, late: 2,
    });
  });

  it("gives the local start minute of a day", () => {
    // Act / Assert
    expect(startMinutes(sentDay("2026-12-15", 1), "Asia/Kolkata")).toBe(540);
    expect(startMinutes(null, "Asia/Kolkata")).toBeNull();
    expect(isWeekOff("2026-12-13", {})).toBe(false);
  });

  it.each([
    ["the company's first day when the person joined earlier", "2026-12-10", "2026-01-05", "2026-12-10"],
    ["the join date when the person joined later", "2026-12-10", "2026-12-14", "2026-12-14"],
    ["today when the company has no day yet", null, "2026-01-05", TODAY],
    ["the company's first day when the join date is unknown", "2026-12-10", undefined, "2026-12-10"],
  ])("counts missing days from %s", (_name, trackingStart, joinedOn, expected) => {
    // Act / Assert
    expect(countsFrom(trackingStart, joinedOn, TODAY)).toBe(expected);
  });

  it("leaves a date before counting starts blank, but still marks a day sent on it", () => {
    // Arrange
    const ctx = { ...CTX, countsFrom: "2026-12-14" };

    // Act / Assert
    expect(markFor("2026-12-11", null, ctx).mark).toBeNull();
    expect(markFor("2026-12-13", null, ctx).mark).toBeNull();
    expect(markFor("2026-12-14", null, ctx).mark).toBe(MARKS.ABSENT);
    expect(markFor("2026-12-11", sentDay("2026-12-11", 8), ctx).mark).toBe(MARKS.PRESENT);
  });
});
