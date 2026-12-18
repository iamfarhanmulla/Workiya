const { coverageOf, toPlanClient, byCategoryThenName } = require("./tourCoverage");

const shop = (id, name, needed, extra = {}) => ({
  id,
  name,
  typeName: "Shop",
  typeCode: "SHOP",
  typePlural: "Shops",
  typeSort: 1,
  category: "A",
  categoryId: 5,
  categorySort: 1,
  visitsEach: 2,
  areaId: 7,
  areaName: "Hill",
  needed,
  assigned: true,
  ...extra,
});

describe("tourCoverage.coverageOf", () => {
  it("counts each client's planned visits up to its target and lists the short ones", () => {
    // Arrange
    const clients = [
      shop(1, "Beta", 2),
      shop(2, "Alpha", 2),
      shop(3, "Gamma", null),
      shop(4, "Delta", 1, {
        typeCode: null, typeName: null, categoryId: null, category: null, categorySort: null,
      }),
      shop(9, "Gone", 3, { assigned: false }),
    ];
    const planned = new Map([
      [1, ["2027-01-05", "2027-01-04", "2027-01-06"]],
      [2, ["2027-01-04"]],
      [3, ["2027-01-04"]],
      [9, ["2027-01-04"]],
    ]);

    // Act
    const coverage = coverageOf(clients, planned);

    // Assert
    expect(coverage).toMatchObject({
      pct: 60, counted: 3, needed: 5, planned: 6,
    });
    expect(coverage.groups[0]).toMatchObject({
      clientType: { code: "SHOP", singular: "Shop", plural: "Shops" },
      counted: 3,
      needed: 4,
      categories: [{
        id: 5, name: "A", clients: 3, visitsEach: 2, counted: 3, needed: 4,
      }],
    });
    expect(coverage.groups[1]).toMatchObject({
      clientType: null, categories: [{ id: null, name: "No category", clients: 1 }],
    });
    expect(coverage.short.map((s) => s.account.name)).toEqual(["Alpha", "Delta"]);
    expect(coverage.short[0]).toMatchObject({ planned: 1, needed: 2, dates: ["2027-01-04"] });
  });

  it("has no percentage without targets", () => {
    // Act
    const coverage = coverageOf([shop(1, "A", null)], new Map());

    // Assert
    expect(coverage.pct).toBeNull();
    expect(coverage.short).toEqual([]);
  });

  it("maps a client to PlanClient and orders by category then name", () => {
    // Act / Assert
    expect(toPlanClient({ id: 1, name: "A" })).toEqual({
      id: 1, name: "A", typeName: null, category: null, areaId: null, areaName: null,
    });
    expect([shop(2, "B", 1), shop(1, "B", 1), shop(3, "A", 1, { categorySort: 9 })]
      .sort(byCategoryThenName).map((c) => c.id)).toEqual([1, 2, 3]);
  });
});
