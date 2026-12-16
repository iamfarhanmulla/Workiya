import {
  changePill, estimatedRevenue, heroBars, needingCount, planMix, weekBoxes,
} from "./platformStats";

const week = (label, visits) => ({ label, visits });

describe("changePill", () => {
  it.each([
    [12, { value: "+12%", dir: "up" }],
    [-8, { value: "-8%", dir: "down" }],
    [0, { value: "0%", dir: "up" }],
    [null, null],
  ])("turns %p into %p", (change, expected) => {
    // Act / Assert
    expect(changePill(change)).toEqual(expected);
  });
});

describe("heroBars", () => {
  it("keeps the last five weeks, oldest first", () => {
    // Arrange
    const weekly = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => week(`W${n}`, n * 10));

    // Act
    const bars = heroBars(weekly);

    // Assert
    expect(bars.map((b) => b.label)).toEqual(["W4", "W5", "W6", "W7", "W8"]);
    expect(bars[4]).toEqual({ label: "W8", value: 80 });
  });
});

describe("weekBoxes", () => {
  it("gives this week, last week, the average and the best week", () => {
    // Arrange
    const weekly = [week("W49", 100), week("W50", 300), week("W51", 200)];

    // Act
    const boxes = weekBoxes(weekly);

    // Assert
    expect(boxes).toEqual([
      { label: "This week", value: "200" },
      { label: "Last week", value: "300" },
      { label: "3-week average", value: "200" },
      { label: "Best week", value: "W50" },
    ]);
  });

  it("says there is no best week when nothing was completed", () => {
    // Act
    const boxes = weekBoxes([week("W51", 0)]);

    // Assert
    expect(boxes.at(-1)).toEqual({ label: "Best week", value: "None yet" });
    expect(weekBoxes([])).toEqual([]);
  });
});

describe("planMix", () => {
  it("counts companies per plan, largest first", () => {
    // Arrange
    const companies = [{ PlanName: "Startup" }, { PlanName: "Pro" }, { PlanName: "Startup" },
      { Plan: "CUSTOM" }];

    // Act
    const mix = planMix(companies);

    // Assert
    expect(mix).toEqual([
      { name: "Startup", count: 2, share: 50 },
      { name: "CUSTOM", count: 1, share: 25 },
      { name: "Pro", count: 1, share: 25 },
    ]);
  });

  it("folds the smallest plans into Other beyond the colour slots", () => {
    // Arrange
    const companies = ["A", "A", "B", "C", "D"].map((PlanName) => ({ PlanName }));

    // Act
    const mix = planMix(companies, 3);

    // Assert
    expect(mix.map((p) => [p.name, p.count])).toEqual([["A", 2], ["B", 1], ["Other", 2]]);
  });
});

describe("estimatedRevenue", () => {
  const plans = [
    { code: "STARTUP", pricePerUser: 100, currency: "INR" },
    { code: "ENTERPRISE", pricePerUser: null, currency: "INR" },
  ];

  it("sums active users times the plan price for active companies only", () => {
    // Arrange
    const companies = [
      { Plan: "STARTUP", SeatCount: 10, IsActive: true },
      { Plan: "STARTUP", SeatCount: 5, IsActive: false },
      { Plan: "ENTERPRISE", SeatCount: 300, IsActive: true },
    ];

    // Act
    const revenue = estimatedRevenue(companies, plans);

    // Assert
    expect(revenue).toEqual({
      amount: 1000, currency: "INR", companies: 1, unpriced: 1,
    });
  });

  it("gives nothing when no plan has a price or prices use different currencies", () => {
    // Arrange
    const companies = [{ Plan: "STARTUP", SeatCount: 1, IsActive: true }];
    const mixed = [...plans, { code: "US", pricePerUser: 5, currency: "USD" }];

    // Act / Assert
    expect(estimatedRevenue(companies, [plans[1]])).toBeNull();
    expect(estimatedRevenue(companies, mixed)).toBeNull();
  });
});

describe("needingCount", () => {
  it("counts companies with at least one attention item", () => {
    // Act / Assert
    expect(needingCount([{ Attention: [{}] }, { Attention: [] }, {}])).toBe(1);
  });
});
