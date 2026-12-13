import { moduleSource, priceLabel, userLimitLabel } from "./plans";

describe("plans helpers", () => {
  it.each([
    [{ pricePerUser: 149 }, "₹ 149"],
    [{ pricePerUser: 1499.5 }, "₹ 1,499.5"],
    [{ pricePerUser: 0 }, "₹ 0"],
    [{ pricePerUser: null }, "Custom price"],
  ])("prices %p as %p", (plan, expected) => {
    // Act / Assert
    expect(priceLabel(plan)).toBe(expected);
  });

  it.each([
    [{ userLimit: 50 }, "Up to 50 users"],
    [{ userLimit: null }, "Unlimited users"],
  ])("labels the user limit of %p", (plan, expected) => {
    // Act / Assert
    expect(userLimitLabel(plan)).toBe(expected);
  });

  it.each([
    [{ core: true, enabled: true, inPlan: true }, "Always included", "muted"],
    [{ enabled: true, inPlan: true }, "In plan", "muted"],
    [{ enabled: false, inPlan: false }, "Not in plan", "muted"],
    [{ enabled: true, inPlan: false }, "Added for this company", "warning"],
    [{ enabled: false, inPlan: true }, "Removed for this company", "warning"],
  ])("says where %p comes from", (module, text, tone) => {
    // Act / Assert
    expect(moduleSource(module)).toEqual({ text, tone });
  });
});
