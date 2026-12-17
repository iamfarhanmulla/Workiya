jest.mock("../repositories/visitPlan.repository");
jest.mock("./dayRules.service");

const visitPlanRepository = require("../repositories/visitPlan.repository");
const dayRulesService = require("./dayRules.service");
const { dayContext, viewOf } = require("./dayContext");
const { dayError, invalid, forbidden } = require("./dayErrors");
const { DEFAULT_RULES } = require("../constants/dayRules");

describe("dayContext", () => {
  it("returns the company's time zone, today and rules", async () => {
    // Arrange
    visitPlanRepository.companyClock.mockResolvedValue({
      time_zone: "Europe/London", today: "2026-12-17",
    });
    dayRulesService.getRules.mockResolvedValue({ ...DEFAULT_RULES, farVisitMeters: 800 });

    // Act
    const ctx = await dayContext(2);

    // Assert
    expect(ctx).toMatchObject({
      companyId: 2, timeZone: "Europe/London", today: "2026-12-17", stats: { farMeters: 800 },
    });
    expect(viewOf(ctx, { id: 30 })).toEqual({
      viewerId: 30, rules: ctx.rules, today: "2026-12-17", mayReview: false,
    });
  });

  it("refuses an unknown company", async () => {
    // Arrange
    visitPlanRepository.companyClock.mockResolvedValue(null);
    dayRulesService.getRules.mockResolvedValue(DEFAULT_RULES);

    // Act
    const run = dayContext(99);

    // Assert
    await expect(run).rejects.toMatchObject({ status: 404, errorCode: "NOT_FOUND" });
  });
});

describe("dayErrors", () => {
  it.each([
    ["DAY_ALREADY_STARTED", 409],
    ["DAY_PENDING_PREVIOUS", 409],
    ["DAY_LOCKED", 409],
    ["LOCATION_REQUIRED", 400],
  ])("%s answers %i with the shared wording", (code, status) => {
    // Act
    const error = dayError(code);

    // Assert
    expect(error).toMatchObject({ status, errorCode: code });
    expect(error.message.length).toBeGreaterThan(10);
    expect(invalid("x")).toMatchObject({ status: 400, errorCode: "VALIDATION_FAILED" });
    expect(forbidden("x")).toMatchObject({ status: 403, errorCode: "FORBIDDEN" });
  });
});
