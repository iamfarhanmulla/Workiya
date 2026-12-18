/* eslint-disable @stylistic/max-len -- readable one-line expectations */
jest.mock("../repositories/tourRules.repository");
jest.mock("../repositories/visitPlan.repository");
jest.mock("./dayRules.service");
jest.mock("./audit.service");
jest.mock("../repositories/tourProgramExtras.repository");

const tourRulesRepository = require("../repositories/tourRules.repository");
const visitPlanRepository = require("../repositories/visitPlan.repository");
const dayRulesService = require("./dayRules.service");
const audit = require("./audit.service");
const extras = require("../repositories/tourProgramExtras.repository");
const plan = require("./tourProgramPlan");
const { tourContext, plannableDayTypes, fieldDayType } = require("./tourContext");
const { logTour, addEvent } = require("./tourAudit");
const errors = require("./tourErrors");
const { DEFAULT_TOUR_RULES } = require("../constants/tourRules");

const ROW = {
  approval_required: false,
  send_by_day: "20",
  change_mode: "FREELY",
  create_planned_visits: true,
  joint_on_manager_plan: false,
  auto_fill_max_areas: 3,
  max_visits_per_day: 10,
  min_visits_per_day: 5,
  min_field_days: 15,
  min_coverage_pct: 80,
  top_category_ids: ["4"],
  flag_off_plan: false,
  far_area_km: "12.5",
  activity_type_id: 9,
};

describe("tourProgramPlan", () => {
  it("maps saved rules and falls back to the defaults", async () => {
    // Arrange
    tourRulesRepository.findRules.mockResolvedValueOnce(ROW).mockResolvedValueOnce(null);

    // Act
    const saved = await plan.tourRules(2);
    const defaults = await plan.tourRules(3);

    // Assert
    expect(saved).toEqual({
      approvalRequired: false,
      sendByDay: 20,
      changeMode: "FREELY",
      createPlannedVisits: true,
      jointOnManagerPlan: false,
      autoFillMaxAreas: 3,
      maxVisitsPerDay: 10,
      minVisitsPerDay: 5,
      minFieldDays: 15,
      minCoveragePct: 80,
      topCategoryIds: [4],
      flagOffPlan: false,
      farAreaKm: 12.5,
      activityTypeId: 9,
    });
    expect(defaults).toEqual({ ...DEFAULT_TOUR_RULES, topCategoryIds: [] });
    expect(plan.toTourRules({ ...ROW, top_category_ids: null, activity_type_id: null }))
      .toMatchObject({ topCategoryIds: [], activityTypeId: null });
  });

  it("reads approved days of people in a date range", async () => {
    // Arrange
    const q = { query: jest.fn().mockResolvedValue({ rows: [{ user_id: 30 }] }) };

    // Act
    const found = await plan.approvedDaysFor(q, {
      companyId: 2, userIds: [30], dateFrom: "2027-01-01", dateTo: "2027-01-31",
    });
    const none = await plan.approvedDaysFor(q, { companyId: 2, userIds: [] });

    // Assert
    expect(found).toEqual([{ user_id: 30 }]);
    expect(none).toEqual([]);
    expect(q.query.mock.calls[0][0]).toMatch(/tp.status = 'APPROVED'/);
    expect(q.query).toHaveBeenCalledTimes(1);
  });
});

describe("tourContext", () => {
  it("collects clock, rules, week off and day types", async () => {
    // Arrange
    visitPlanRepository.companyClock.mockResolvedValue({ time_zone: "Asia/Kolkata", today: "2027-01-04" });
    tourRulesRepository.findRules.mockResolvedValue(null);
    dayRulesService.getRules.mockResolvedValue({ weekOff: [0, 6] });
    dayRulesService.catalog.mockResolvedValue({
      dayTypes: [
        {
          id: 1, code: "MEETING", visitsExpected: false, shownToReps: true,
        },
        {
          id: 2, code: null, visitsExpected: true, shownToReps: true,
        },
        {
          id: 3, code: "FIELD", visitsExpected: true, shownToReps: false,
        },
      ],
    });

    // Act
    const ctx = await tourContext(2);

    // Assert
    expect(ctx).toMatchObject({
      companyId: 2, timeZone: "Asia/Kolkata", today: "2027-01-04", weekOff: [0, 6],
    });
    expect(plannableDayTypes(ctx).map((t) => t.id)).toEqual([1, 2]);
    expect(fieldDayType(ctx).id).toBe(2);
    expect(fieldDayType({ dayTypes: [] })).toBeNull();
  });

  it("refuses an unknown company", async () => {
    // Arrange
    visitPlanRepository.companyClock.mockResolvedValue(null);
    dayRulesService.getRules.mockResolvedValue({ weekOff: [0] });
    dayRulesService.catalog.mockResolvedValue({ dayTypes: [] });

    // Act
    const error = await tourContext(9).catch((e) => e);

    // Assert
    expect(error).toMatchObject({ status: 404, errorCode: "NOT_FOUND" });
  });
});

describe("tourAudit and tourErrors", () => {
  it("writes audit entries and plan events", async () => {
    // Act
    await logTour({ user: { id: 20 }, ip: "1.2.3.4", userAgent: "ua" }, "TOUR_SENT", { companyId: 2, entityId: 5 });
    await addEvent("tx", "SENT", { companyId: 2, userId: 30 });

    // Assert
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "TOUR_SENT", entityType: "TOUR_PROGRAM", entityId: 5, performedBy: 20, oldValue: null, ipAddress: "1.2.3.4",
    }));
    expect(extras.insertEvent).toHaveBeenCalledWith("tx", { companyId: 2, userId: 30, event: "SENT" });
  });

  it("builds errors with the right status", () => {
    // Act / Assert
    expect(errors.tourError("TOUR_DAY_PAST")).toMatchObject({ status: 409, errorCode: "TOUR_DAY_PAST" });
    expect(errors.invalid("x")).toMatchObject({ status: 400, errorCode: "VALIDATION_FAILED" });
    expect(errors.notOwnClient()).toMatchObject({ status: 400, errorCode: "CROSS_COMPANY_REFERENCE" });
    expect(errors.forbidden("x").status).toBe(403);
    expect(errors.notFound().message).toBe("Plan not found.");
    expect(errors.wrongStatus("x").status).toBe(422);
  });
});
