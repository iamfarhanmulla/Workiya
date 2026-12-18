/* eslint-disable @stylistic/max-len -- readable one-line test names and fixtures */
const { autoFill } = require("./tourAutoFill");

const RULES = {
  autoFillMaxAreas: 2, maxVisitsPerDay: 3, farAreaKm: 15, workingDays: 4,
};
// Hill and Lake ~1.5 km apart; Far ~110 km away.
const AREAS = [
  { id: 1, latitude: 19.1, longitude: 72.88 },
  { id: 2, latitude: 19.11, longitude: 72.89 },
  { id: 3, latitude: 20.1, longitude: 72.88 },
];
const client = (id, areaId, needed, categorySort = 1, name = `C${id}`) => ({
  id, name, areaId, needed, categorySort,
});

describe("tourAutoFill.autoFill", () => {
  it("starts with the area that needs most, adds the nearest one and never repeats a client in a day", () => {
    // Arrange
    const clients = [client(1, 1, 2), client(2, 1, 1), client(3, 2, 1), client(4, 3, 1)];

    // Act
    const plan = autoFill({
      dates: ["2027-01-04", "2027-01-05"], clients, areas: AREAS, planned: new Map(), rules: RULES,
    });

    // Assert
    expect(plan[0]).toEqual({ date: "2027-01-04", areaIds: [1, 2], accountIds: [1, 2, 3] });
    expect(plan[1].accountIds).toEqual(expect.arrayContaining([1]));
    plan.forEach((day) => expect(new Set(day.accountIds).size).toBe(day.accountIds.length));
  });

  it("keeps far areas apart, caps the day and counts visits already planned", () => {
    // Arrange
    const clients = [client(1, 1, 1), client(2, 3, 1), client(3, 1, 3), client(5, 1, null)];
    const planned = new Map([[3, ["2027-01-02", "2027-01-03"]]]);

    // Act
    const plan = autoFill({
      dates: ["2027-01-04", "2027-01-05", "2027-01-06"],
      clients,
      areas: AREAS,
      planned,
      rules: { ...RULES, maxVisitsPerDay: 1 },
    });

    // Assert
    expect(plan.map((p) => p.accountIds.length)).toEqual([1, 1, 1]);
    expect(plan.flatMap((p) => p.accountIds).sort()).toEqual([1, 2, 3]);
    expect(plan.every((p) => p.areaIds.length === 1)).toBe(true);
  });

  it("spaces a client's visits when it can and groups clients without an area", () => {
    // Arrange
    const clients = [client(1, null, 2), client(2, null, 2), client(3, null, 1)];

    // Act
    const plan = autoFill({
      dates: ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07"],
      clients,
      areas: [],
      planned: new Map(),
      rules: {
        ...RULES, maxVisitsPerDay: 1, workingDays: 8, autoFillMaxAreas: 1,
      },
    });

    // Assert
    expect(plan.map((p) => p.accountIds[0])).toEqual([1, 2, 3, 1]);
    expect(plan[0].areaIds).toEqual([]);
  });

  it("is deterministic and leaves dates out when nothing is needed", () => {
    // Arrange
    const input = {
      dates: ["2027-01-04", "2027-01-05"],
      clients: [client(2, 1, 1, 2, "B"), client(1, 1, 1, 2, "B")],
      areas: AREAS,
      planned: undefined,
      rules: { ...RULES, autoFillMaxAreas: 0 },
    };

    // Act
    const first = autoFill(input);
    const second = autoFill(input);
    const none = autoFill({
      dates: ["2027-01-04"], clients: [], areas: [], rules: RULES,
    });

    // Assert
    expect(first).toEqual(second);
    expect(first).toEqual([{ date: "2027-01-04", areaIds: [1], accountIds: [1, 2] }]);
    expect(none).toEqual([]);
    expect(autoFill({ rules: RULES })).toEqual([]);
  });
});
