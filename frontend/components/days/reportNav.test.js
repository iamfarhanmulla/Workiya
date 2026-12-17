import {
  NAV_KEY, neighbours, parseNav, reportHref, saveReportNav,
} from "./reportNav";

describe("reportNav", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("keeps the list order for previous and next", () => {
    // Act
    saveReportNav([5, "7", 9]);

    // Assert
    expect(parseNav(window.sessionStorage.getItem(NAV_KEY))).toEqual([5, 7, 9]);
  });

  it("reads nothing from missing or broken data", () => {
    // Act / Assert
    expect(parseNav("")).toEqual([]);
    expect(parseNav("{not json")).toEqual([]);
    expect(parseNav("{\"a\":1}")).toEqual([]);
  });

  it("finds the previous and next report", () => {
    // Act / Assert
    expect(neighbours([5, 7, 9], "7")).toEqual({
      index: 1, total: 3, prev: 5, next: 9,
    });
    expect(neighbours([5, 7], 5)).toEqual({
      index: 0, total: 2, prev: null, next: 7,
    });
    expect(neighbours([5, 7], 8)).toBeNull();
    expect(reportHref(7)).toBe("/dashboard/daily-reports/7");
  });
});
