/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
const {
  statusOf, lastActivityOf, toRow, sortRows, kpisOf, planMatchOf,
} = require("./teamTodayRows");
const { DEFAULT_RULES } = require("../constants/dayRules");

const CTX = { rules: DEFAULT_RULES, timeZone: "Asia/Kolkata" };

function member(overrides = {}) {
  return {
    user_id: 30,
    user_json: { id: 30, name: "Eve" },
    day_id: 5,
    status: "IN_PROGRESS",
    started_at: new Date("2026-12-17T03:30:00Z"),
    start_latitude: 19.07,
    start_longitude: 72.87,
    start_accuracy_m: 10,
    start_address: null,
    ended_at: null,
    auto_closed: false,
    dt_name: "Field work",
    dt_counts_as: "PRESENT",
    dt_visits_expected: true,
    visits_done: 2,
    planned: 4,
    last_at: new Date("2026-12-17T06:00:00Z"),
    last_client: "Alpha Store",
    last_latitude: 19.1,
    last_longitude: 72.9,
    companion_names: [],
    ...overrides,
  };
}

describe("team today rows", () => {
  it.each([
    [{ day_id: null }, "NOT_STARTED"],
    [{ dt_counts_as: "LEAVE" }, "LEAVE"],
    [{ dt_counts_as: "HOLIDAY" }, "HOLIDAY"],
    [{ status: "SUBMITTED" }, "REPORT_SENT"],
    [{ status: "AUTO_CLOSED", ended_at: new Date() }, "DAY_ENDED"],
    [{ dt_visits_expected: false }, "NON_FIELD"],
    [{ visits_done: 0 }, "STARTED_NO_VISITS"],
    [{}, "ON_FIELD"],
  ])("status of %p is %s", (overrides, status) => {
    // Act / Assert
    expect(statusOf(member(overrides))).toBe(status);
  });

  it("picks the latest activity: a visit, ending or starting the day", () => {
    // Act
    const visit = lastActivityOf(member());
    const ended = lastActivityOf(member({ ended_at: new Date("2026-12-17T12:00:00Z"), auto_closed: true }));
    const started = lastActivityOf(member({ last_at: null }));
    const unnamed = lastActivityOf(member({ last_client: null }));

    // Assert
    expect(visit).toEqual({
      at: "2026-12-17T06:00:00.000Z",
      text: "Visit: Alpha Store",
      place: {
        latitude: 19.1, longitude: 72.9, accuracyM: null, address: null,
      },
    });
    expect(ended).toMatchObject({ text: "Day closed", place: null });
    expect(lastActivityOf(member({ ended_at: new Date("2026-12-17T12:00:00Z") })).text)
      .toBe("Ended the day");
    expect(started).toMatchObject({ text: "Started the day", place: { latitude: 19.07 } });
    expect(unnamed.text).toBe("Visit reported");
    expect(lastActivityOf(member({ last_at: null, started_at: null }))).toBeNull();
  });

  it("maps a row and sorts the ones needing attention first", () => {
    // Arrange
    const rows = [
      toRow(member({ user_json: { id: 1, name: "A" } }), CTX),
      toRow(member({
        user_json: { id: 2, name: "B" }, day_id: null, started_at: null, start_latitude: null,
      }), CTX),
      toRow(member({ user_json: { id: 3, name: "C" }, visits_done: 0 }), CTX),
      toRow(member({ user_json: { id: 4, name: "D" }, day_id: null, started_at: null }), CTX),
    ];

    // Act
    const sorted = sortRows(rows);

    // Assert
    expect(rows[0]).toMatchObject({
      status: "ON_FIELD", dayType: "Field work", late: false, dayId: 5, companions: [],
    });
    expect(rows[1]).toMatchObject({
      late: false, startedAt: null, start: null, dayId: null,
    });
    expect(sorted.map((r) => r.user.id)).toEqual([2, 4, 3, 1]);
  });

  it("adds up the KPI tiles", () => {
    // Arrange
    const rows = [
      member({ started_at: new Date("2026-12-17T06:00:00Z"), companion_names: ["Max"] }),
      member({
        user_json: { id: 31, name: "Raj" }, day_id: null, started_at: null, visits_done: 0, planned: 2,
      }),
      member({
        user_json: { id: 32, name: "Sam" }, dt_counts_as: "LEAVE", visits_done: 0, planned: 0,
      }),
      member({ user_json: { id: 33, name: "Ann" }, status: "SUBMITTED", ended_at: new Date() }),
    ].map((row) => toRow(row, CTX));

    // Act
    const kpis = kpisOf(rows);

    // Assert
    expect(kpis).toEqual({
      team: 4,
      started: 2,
      onTime: 1,
      late: 1,
      notStarted: 1,
      onLeave: 1,
      visitsDone: 4,
      planned: 10,
      jointWorking: ["Eve with Max"],
      reportsSent: 1,
      onField: 1,
      awayFromPlan: 0,
    });
  });

  it("shows the approved plan of the date and whether the last visit is in its areas", () => {
    // Arrange
    const plan = { area_names: ["Andheri", "Bandra"], client_count: 7 };

    // Act
    const inPlan = toRow(member({ last_area: "Bandra" }), CTX, plan);
    const away = toRow(member({ last_area: "Thane" }), CTX, plan);
    const noVisit = toRow(member({ last_at: null, last_area: null }), CTX, plan);
    const noPlan = toRow(member({ last_area: "Thane" }), CTX);

    // Assert
    expect(inPlan).toMatchObject({ plannedAreas: ["Andheri", "Bandra"], plannedClients: 7, planMatch: "IN_PLAN" });
    expect(away.planMatch).toBe("AWAY");
    expect(noVisit.planMatch).toBeNull();
    expect(noPlan).toMatchObject({ plannedAreas: [], plannedClients: null, planMatch: null });
    expect(planMatchOf(member({ last_area: null }), plan)).toBeNull();
    expect(planMatchOf(member({ last_area: "Thane" }), { area_names: null, client_count: null })).toBeNull();
    expect(toRow(member(), CTX, { area_names: null, client_count: null })).toMatchObject({ plannedAreas: [], plannedClients: 0 });
    expect(kpisOf([inPlan, away, noVisit, noPlan]).awayFromPlan).toBe(1);
  });
});
