/* eslint-disable @stylistic/max-len -- readable one-line test names and fixtures */
const { warningsOf, farPair } = require("./tourWarnings");
const { DEFAULT_TOUR_RULES } = require("../constants/tourRules");

const RULES = { ...DEFAULT_TOUR_RULES, topCategoryIds: [5], minFieldDays: 3 };
const CENTRES = new Map([[1, { lat: 12.97, lng: 77.59 }], [2, { lat: 12.97, lng: 77.75 }],
  [3, { lat: 12.975, lng: 77.6 }]]);
const day = (date, extra = {}) => ({
  date, weekOff: false, planned: true, fieldDay: true, clients: [], areas: [], ...extra,
});
const many = (n) => Array.from({ length: n }, (_, i) => i + 1);

describe("tourWarnings.warningsOf", () => {
  it("flags busy, light, spread and far days, unplanned days and the month checks", () => {
    // Arrange
    const days = [
      day("2027-01-04", { clients: many(14) }),
      day("2027-01-05", {
        clients: many(9),
        areas: [{ id: 1, name: "Centre" }, { id: 2, name: "Whitefield" }, { id: 3, name: "Park" }],
      }),
      day("2027-01-06", { clients: many(2) }),
      day("2027-01-07", { planned: false, fieldDay: false }),
      day("2027-01-01", { planned: false, fieldDay: false }),
      day("2027-01-03", { weekOff: true, planned: false }),
      day("2027-01-08", { fieldDay: false }),
    ];
    const clients = [
      {
        id: 1, name: "Top shop", needed: 4, categoryId: 5, assigned: true,
      },
      {
        id: 2, name: "Other", needed: 4, categoryId: 6, assigned: true,
      },
    ];

    // Act
    const { byDate, all } = warningsOf({
      days,
      centres: CENTRES,
      rules: RULES,
      today: "2027-01-02",
      coverage: { pct: 40 },
      clients,
      plannedDates: new Map([[1, ["2027-01-04", "2027-01-05"]]]),
    });

    // Assert
    expect(byDate.get("2027-01-04")).toEqual([{
      code: "DAY_TOO_MANY", date: "2027-01-04", text: "14 visits planned, more than 12 a day",
    }]);
    expect(byDate.get("2027-01-05").map((w) => w.code)).toEqual(["DAY_TOO_MANY_AREAS", "AREAS_FAR"]);
    expect(byDate.get("2027-01-05")[1].text).toBe("Areas about 17 km apart: Centre, Whitefield");
    expect(byDate.get("2027-01-06")[0].text).toBe("2 visits planned, fewer than 8 a day");
    expect(byDate.get("2027-01-07")[0].code).toBe("DAY_NOT_PLANNED");
    expect(byDate.get("2027-01-01")).toEqual([]);
    expect(byDate.get("2027-01-03")).toEqual([]);
    expect(all.slice(-2)).toEqual([
      { code: "LOW_COVERAGE", date: null, text: "Coverage 40%, below 90%" },
      {
        code: "TOP_CATEGORY_SHORT", date: null, text: "Top shop: 2 of 4 visits planned", accountId: 1,
      },
    ]);
    expect(all.find((w) => w.code === "FEW_FIELD_DAYS")).toBeUndefined();
  });

  it("checks field days and skips coverage without targets", () => {
    // Act
    const { all } = warningsOf({
      days: [day("2027-01-04", { clients: many(8) })],
      centres: new Map(),
      rules: { ...RULES, topCategoryIds: [] },
      today: "2027-01-02",
      coverage: { pct: null },
      clients: [],
      plannedDates: new Map(),
    });

    // Assert
    expect(all).toEqual([{ code: "FEW_FIELD_DAYS", date: null, text: "1 field day, fewer than 3" }]);
  });

  it("finds no far pair for areas without a centre", () => {
    // Act / Assert
    expect(farPair([{ id: 8, name: "X" }, { id: 9, name: "Y" }], CENTRES, 15)).toBeNull();
  });
});
