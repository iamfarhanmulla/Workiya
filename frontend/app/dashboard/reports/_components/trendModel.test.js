import { trendColumns, trendTotals } from "./trendModel";

const WEEKS = [
  { weekStart: "2026-11-02", completed: 6, missed: 2 },
  { weekStart: "2026-11-09", completed: 0, missed: 0 },
  { weekStart: "2026-11-16", completed: 3, missed: 1 },
];

describe("trendTotals", () => {
  it("sums the range and finds this week and the busiest week", () => {
    // Act
    const totals = trendTotals(WEEKS);

    // Assert
    expect(totals).toEqual({
      thisWeek: 3, completed: 9, missed: 3, best: WEEKS[0],
    });
  });

  it("has no best week when nothing was completed", () => {
    // Act
    const empty = trendTotals([]);
    const zero = trendTotals([WEEKS[1]]);

    // Assert
    expect(empty).toEqual({
      thisWeek: 0, completed: 0, missed: 0, best: null,
    });
    expect(zero.best).toBeNull();
  });
});

describe("trendColumns", () => {
  it("scales stacks to the busiest week and splits each by completed and missed", () => {
    // Act
    const cols = trendColumns(WEEKS);

    // Assert
    expect(cols.map((c) => [c.done, c.miss])).toEqual([[75, 25], [0, 0], [37.5, 12.5]]);
    expect(cols[2].week).toBe(WEEKS[2]);
  });
});
