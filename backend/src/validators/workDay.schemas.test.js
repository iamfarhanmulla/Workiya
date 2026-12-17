const {
  startDayBody, endDayBody, dayRulesBody, myDaysQuery, MAX_ACCURACY_M,
} = require("./workDay.schemas");
const { DEFAULT_RULES } = require("../constants/dayRules");

const HOME = { latitude: 19.07, longitude: 72.87 };

function dayType(overrides = {}) {
  return {
    name: "Field work",
    icon: "route",
    countsAs: "PRESENT",
    visitsExpected: true,
    locationNeeded: true,
    shownToReps: true,
    sortOrder: 1,
    ...overrides,
  };
}

describe("workDay.schemas place accuracy", () => {
  it("keeps a very large accuracy (IP-based location) as the largest stored value", () => {
    // Act
    const start = startDayBody.parse({ dayTypeId: 1, ...HOME, accuracyM: 3500000 });
    const end = endDayBody.parse({ ...HOME, accuracyM: 250000.7 });

    // Assert
    expect(start.accuracyM).toBe(MAX_ACCURACY_M);
    expect(end.accuracyM).toBe(MAX_ACCURACY_M);
  });

  it("rounds a fractional accuracy and keeps null or missing ones", () => {
    // Act
    const rounded = startDayBody.parse({ dayTypeId: 1, ...HOME, accuracyM: 12.6 });
    const none = startDayBody.parse({ dayTypeId: 1, ...HOME, accuracyM: null });
    const missing = startDayBody.parse({ dayTypeId: 1 });

    // Assert
    expect(rounded.accuracyM).toBe(13);
    expect(none.accuracyM).toBeNull();
    expect(missing.accuracyM).toBeUndefined();
  });

  it("still refuses a negative or non-number accuracy", () => {
    // Act
    const negative = startDayBody.safeParse({ dayTypeId: 1, ...HOME, accuracyM: -5 });
    const word = startDayBody.safeParse({ dayTypeId: 1, ...HOME, accuracyM: "far" });

    // Assert
    expect(negative.success).toBe(false);
    expect(word.success).toBe(false);
  });
});

describe("workDay.schemas day rules", () => {
  it("turns off location and visits for leave and holiday day types", () => {
    // Arrange
    const body = {
      rules: { ...DEFAULT_RULES },
      dayTypes: [
        dayType(),
        dayType({ name: "Comp off", countsAs: "LEAVE" }),
        dayType({ name: "Festival", countsAs: "HOLIDAY" }),
      ],
      travelModes: [],
    };

    // Act
    const parsed = dayRulesBody.parse(body);

    // Assert
    expect(parsed.dayTypes.map((t) => [t.visitsExpected, t.locationNeeded])).toEqual([
      [true, true], [false, false], [false, false],
    ]);
  });

  it("refuses every day of the week as week off", () => {
    // Act
    const result = dayRulesBody.safeParse({
      rules: { ...DEFAULT_RULES, weekOff: [0, 1, 2, 3, 4, 5, 6] },
      dayTypes: [dayType()],
      travelModes: [],
    });

    // Assert
    expect(result.success).toBe(false);
  });
});

describe("workDay.schemas my days query", () => {
  it("leaves the month out when none is given (all months)", () => {
    // Act
    const all = myDaysQuery.parse({});
    const one = myDaysQuery.parse({ month: "2026-11", page: "2" });

    // Assert
    expect(all).toEqual({ page: 1, pageSize: 15 });
    expect(one).toEqual({ month: "2026-11", page: 2, pageSize: 15 });
  });
});
