const {
  toWorkDayDto, toPlace, visitsOf, dayFacts, offPlanCount,
} = require("./workDay.dto");
const { dayRow, MANAGER } = require("../../../test/helpers/workDayFixtures");
const { DEFAULT_RULES } = require("../../constants/dayRules");

const VIEW = {
  viewerId: 30, rules: DEFAULT_RULES, today: "2026-12-17", mayReview: false,
};

describe("toWorkDayDto", () => {
  it("maps a sent day with visits, km and flags", () => {
    // Arrange
    const row = dayRow({
      status: "SUBMITTED",
      started_at: new Date("2026-12-17T05:20:00Z"),
      ended_at: new Date("2026-12-17T13:00:00Z"),
      end_latitude: 19.1,
      end_longitude: 72.9,
      submitted_at: new Date("2026-12-17T13:00:00Z"),
      km_auto: 18.4,
      km_reported: 22,
      travel_mode_id: 3,
      travel_mode_name: "Bike",
      done: 5,
      done_planned: 3,
      far_count: 1,
      planned: 4,
      planned_done: 3,
      by_type: [{
        code: "SHOP", singular: "Shop", plural: "Shops", count: 4,
      }, {
        code: null, singular: null, plural: null, count: 1,
      }],
      areas_json: [{ id: 4, name: "Andheri" }],
      companions_json: [MANAGER],
      manager_json: MANAGER,
    });

    // Act
    const dto = toWorkDayDto(row, VIEW);

    // Assert
    expect(dto).toMatchObject({
      id: 5,
      date: "2026-12-17",
      status: "SUBMITTED",
      user: { id: 30 },
      dayType: {
        id: 1, code: "FIELD", countsAs: "PRESENT", visitsExpected: true,
      },
      travelMode: { id: 3, name: "Bike" },
      start: {
        latitude: 19.076, longitude: 72.8777, accuracyM: 12, address: "Andheri",
      },
      end: {
        latitude: 19.1, longitude: 72.9, accuracyM: null, address: null,
      },
      workedMinutes: 460,
      late: true,
      kmAuto: 18.4,
      kmReported: 22,
      km: 22,
      kmEdited: true,
      areas: [{ id: 4, name: "Andheri" }],
      companions: [{ id: 20 }],
      visits: {
        done: 5, planned: 4, plannedDone: 3, extra: 2, missed: 1,
      },
      sentLate: false,
      reviewer: { id: 20 },
      locked: false,
      canEdit: true,
      canSend: false,
      canReview: false,
    });
    expect(dto.visits.byType[1]).toEqual({
      code: null, singular: "Other", plural: "Others", count: 1,
    });
    expect(dto.flags.map((f) => f.code)).toEqual(["FAR_VISIT", "PLAN_MISSED", "KM_EDITED", "LATE"]);
    expect(dto.flags[3].text).toBe("Started late at 10:50");
  });

  it("maps an open day without stats or places", () => {
    // Arrange
    const row = dayRow({
      start_latitude: null,
      done: undefined,
      planned: null,
      by_type: null,
      areas_json: null,
      companions_json: null,
      user_json: null,
    });

    // Act
    const dto = toWorkDayDto(row, { ...VIEW, now: new Date("2026-12-17T05:45:00Z") });

    // Assert
    expect(dto).toMatchObject({
      start: null,
      end: null,
      travelMode: null,
      workedMinutes: 120,
      km: null,
      areas: [],
      companions: [],
      reviewedBy: null,
      canSend: true,
      flags: [],
    });
    expect(dto.visits).toEqual({
      done: 0, planned: 0, plannedDone: 0, extra: 0, missed: 0, byType: [], offPlan: 0,
    });
    expect(dto.plan).toBeNull();
    expect(dto.offPlanReason).toBeNull();
  });

  it("counts and flags visits not in the approved plan and shows the plan of the day", () => {
    // Arrange
    const row = dayRow({
      done: 4,
      done_planned: 2,
      off_plan_reason: "Client called me over",
      tp_approved: true,
      tp_day_id: 9,
      tp_day_type: "Field work",
      tp_areas: ["Andheri", "Bandra"],
      tp_clients: 6,
    });

    // Act
    const dto = toWorkDayDto(row, VIEW);
    const unflagged = toWorkDayDto(row, { ...VIEW, flagOffPlan: false });

    // Assert
    expect(dto.visits.offPlan).toBe(2);
    expect(dto.flags).toContainEqual({
      code: "OFF_PLAN", text: "2 visits not in the approved plan",
    });
    expect(dto.offPlanReason).toBe("Client called me over");
    expect(dto.plan).toEqual({ areas: ["Andheri", "Bandra"], clients: 6, dayType: "Field work" });
    expect(unflagged.visits.offPlan).toBe(0);
    expect(unflagged.flags.map((f) => f.code)).not.toContain("OFF_PLAN");
  });

  it("counts nothing off plan without an approved plan, and maps a plan without details", () => {
    // Arrange
    const noPlan = dayRow({ done: 3, done_planned: 0, tp_approved: false });
    const bare = dayRow({
      tp_approved: true, tp_day_id: 9, tp_areas: null, tp_clients: null, tp_day_type: null,
    });

    // Act / Assert
    expect(offPlanCount(noPlan, VIEW)).toBe(0);
    expect(toWorkDayDto(noPlan, VIEW).plan).toBeNull();
    expect(toWorkDayDto(bare, VIEW).plan).toEqual({ areas: [], clients: 0, dayType: null });
  });

  it("builds the pure-rule facts and places", () => {
    // Act / Assert
    expect(dayFacts(dayRow())).toMatchObject({
      id: 5, userId: 30, workDate: "2026-12-17", countsAs: "PRESENT", dayTypeName: "Field work",
    });
    expect(toPlace(undefined, 1, 2, "x")).toBeNull();
    expect(visitsOf({
      done: 1, done_planned: 3, planned: 1, planned_done: 2,
    }))
      .toMatchObject({ extra: 0, missed: 0 });
  });
});
