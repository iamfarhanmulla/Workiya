/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
jest.mock("../repositories/teamToday.repository");
jest.mock("./tourProgramPlan");
jest.mock("./dayContext", () => ({
  ...jest.requireActual("./dayContext"), dayContext: jest.fn(),
}));

const teamTodayRepository = require("../repositories/teamToday.repository");
const { approvedDaysFor } = require("./tourProgramPlan");
const { dayContext } = require("./dayContext");
const attendanceService = require("./attendance.service");
const { teamToday } = require("./teamToday.service");
const { USERS } = require("../../test/helpers/apiHarness");
const { dayCtx } = require("../../test/helpers/workDayFixtures");

function member(id, overrides = {}) {
  return {
    user_id: id, user_json: { id, name: `P${id}` }, day_id: null, visits_done: 0, planned: 0, companion_names: [], ...overrides,
  };
}

function day(id, userId, workDate, overrides = {}) {
  return {
    id,
    user_id: userId,
    work_date: workDate,
    status: "APPROVED",
    started_at: new Date(`${workDate}T03:30:00Z`),
    ended_at: new Date(`${workDate}T11:30:00Z`),
    submitted_at: new Date(`${workDate}T11:30:00Z`),
    unlocked_at: null,
    dt_name: "Field work",
    dt_counts_as: "PRESENT",
    ...overrides,
  };
}

beforeEach(() => {
  dayContext.mockResolvedValue(dayCtx());
  approvedDaysFor.mockResolvedValue([]);
  teamTodayRepository.countingStarts.mockResolvedValue({ trackingStart: "2026-11-02", joinedOn: new Map() });
});

describe("teamToday.service", () => {
  it("lists the manager's team on today's date, needs-attention first", async () => {
    // Arrange
    teamTodayRepository.teamOnDate.mockResolvedValue([
      member(31, {
        day_id: 8, status: "IN_PROGRESS", dt_counts_as: "PRESENT", dt_visits_expected: true, visits_done: 2, started_at: new Date("2026-12-17T03:30:00Z"), last_at: new Date("2026-12-17T05:00:00Z"), last_area: "Thane",
      }),
      member(32),
    ]);
    approvedDaysFor.mockResolvedValue([{
      user_id: 31, work_date: "2026-12-17", day_type_name: "Field work", area_names: ["Andheri"], client_count: 6,
    }]);

    // Act
    const result = await teamToday(USERS.manager, { branchId: 4 });

    // Assert
    const [params, filters] = teamTodayRepository.teamOnDate.mock.calls[0];
    expect(params).toEqual({ teamManagerId: 20, teamCompanyId: 2 });
    expect(filters).toMatchObject({ companyId: 2, date: "2026-12-17", branchId: 4 });
    expect(result.date).toBe("2026-12-17");
    expect(result.rows.map((r) => r.status)).toEqual(["NOT_STARTED", "ON_FIELD"]);
    expect(result.kpis).toMatchObject({
      team: 2, started: 1, notStarted: 1, visitsDone: 2, awayFromPlan: 1,
    });
    expect(approvedDaysFor).toHaveBeenCalledWith(expect.anything(), {
      companyId: 2, userIds: [31, 32], dateFrom: "2026-12-17", dateTo: "2026-12-17",
    });
    expect(result.rows[1]).toMatchObject({ plannedAreas: ["Andheri"], plannedClients: 6, planMatch: "AWAY" });
    expect(result.rows[0]).toMatchObject({ plannedAreas: [], plannedClients: null, planMatch: null });
  });

  it("uses the asked date", async () => {
    // Arrange
    teamTodayRepository.teamOnDate.mockResolvedValue([]);

    // Act
    const result = await teamToday(USERS.admin, { date: "2026-12-10" });

    // Assert
    expect(result).toMatchObject({ date: "2026-12-10", rows: [] });
    expect(teamTodayRepository.teamOnDate.mock.calls[0][0]).toEqual({ scopeViewerId: 10 });
  });
});

describe("attendance.service", () => {
  it("builds the team sheet with marks, totals and KPIs", async () => {
    // Arrange
    teamTodayRepository.people.mockResolvedValue([member(31), member(32)]);
    teamTodayRepository.daysBetween.mockResolvedValue([
      day(1, 31, "2026-12-15"),
      day(2, 31, "2026-12-16", { started_at: new Date("2026-12-16T06:00:00Z") }),
      day(3, 31, "2026-12-17", { status: "IN_PROGRESS", ended_at: null }),
      day(4, 32, "2026-12-17", { status: "SUBMITTED", dt_counts_as: "LEAVE", dt_name: "Leave" }),
      day(5, 32, "2026-12-16", { status: "AUTO_CLOSED" }),
    ]);

    // Act
    const sheet = await attendanceService.teamMonth(USERS.manager, { month: "2026-12" });

    // Assert
    expect(teamTodayRepository.daysBetween).toHaveBeenCalledWith(2, [31, 32], "2026-12-01", "2026-12-31");
    expect(sheet.month).toBe("2026-12");
    expect(sheet.dates).toHaveLength(31);
    expect(sheet.rows[0].marks[14]).toMatchObject({ date: "2026-12-15", mark: "P", dayId: 1 });
    expect(sheet.rows[0].totals).toMatchObject({ present: 1, half: 1, late: 1 });
    expect(sheet.rows[1].marks[15]).toMatchObject({ mark: "A", status: "AUTO_CLOSED" });
    expect(sheet.kpis).toEqual({
      presentToday: 1,
      teamSize: 2,
      onLeaveToday: 1,
      notStartedToday: 0,
      attendancePct: 9,
      workingDaysSoFar: 15,
      lateStarts: 1,
      latePeople: 1,
      daysNoReport: 26,
    });
  });

  it("returns an empty sheet and no percentage for nobody", async () => {
    // Arrange
    teamTodayRepository.people.mockResolvedValue([]);
    teamTodayRepository.daysBetween.mockResolvedValue([]);

    // Act
    const sheet = await attendanceService.teamMonth(USERS.admin, {});

    // Assert
    expect(sheet.rows).toEqual([]);
    expect(sheet.kpis).toMatchObject({ teamSize: 0, attendancePct: null, notStartedToday: 0 });
    expect(attendanceService.attendancePct([], new Set())).toBeNull();
  });

  it("counts nobody as not started on a week off and shows one's own month", async () => {
    // Arrange
    dayContext.mockResolvedValue(dayCtx({ today: "2026-12-20" }));
    teamTodayRepository.daysBetween.mockResolvedValue([day(1, 30, "2026-12-15", { ended_at: new Date("2026-12-15T07:30:00Z") })]);

    // Act
    const mine = await attendanceService.myMonth(USERS.employee, {});
    const kpis = attendanceService.kpisOf([{ marks: mine.marks }], mine.dates, "2026-12-20");

    // Assert
    expect(teamTodayRepository.daysBetween).toHaveBeenCalledWith(2, [30], "2026-12-01", "2026-12-31");
    expect(mine.marks[14]).toMatchObject({ mark: "HALF", workedMinutes: 240 });
    expect(mine.totals).toMatchObject({ half: 1 });
    expect(kpis.notStartedToday).toBe(0);
  });

  it("leaves days before the company's first daily report and before a person joined blank", async () => {
    // Arrange (today 2026-12-17, Sundays off; reports started 12-10; P32 joined 12-14)
    teamTodayRepository.people.mockResolvedValue([member(31), member(32)]);
    teamTodayRepository.countingStarts.mockResolvedValue({
      trackingStart: "2026-12-10", joinedOn: new Map([[31, "2026-01-05"], [32, "2026-12-14"]]),
    });
    teamTodayRepository.daysBetween.mockResolvedValue([day(1, 31, "2026-12-10"), day(2, 32, "2026-12-15")]);

    // Act
    const sheet = await attendanceService.teamMonth(USERS.manager, { month: "2026-12" });

    // Assert
    const [first, joiner] = sheet.rows.map((row) => Object.fromEntries(row.marks.map((m) => [m.date, m.mark])));
    expect([first["2026-12-09"], first["2026-12-10"], first["2026-12-11"]]).toEqual([null, "P", "A"]);
    expect([joiner["2026-12-11"], joiner["2026-12-13"], joiner["2026-12-14"], joiner["2026-12-15"]]).toEqual([null, null, "A", "P"]);
    expect(sheet.rows[0].totals).toMatchObject({ present: 1, absent: 5 });
    expect(sheet.rows[1].totals).toMatchObject({ present: 1, absent: 2 });
    expect(sheet.kpis).toMatchObject({ workingDaysSoFar: 7, daysNoReport: 7, attendancePct: 22 });
  });

  it("counts nothing before today for a company with no daily report yet", async () => {
    // Arrange
    teamTodayRepository.people.mockResolvedValue([member(31)]);
    teamTodayRepository.countingStarts.mockResolvedValue({ trackingStart: null, joinedOn: new Map([[31, "2025-06-01"]]) });
    teamTodayRepository.daysBetween.mockResolvedValue([]);

    // Act
    const sheet = await attendanceService.teamMonth(USERS.manager, { month: "2026-12" });
    const mine = await attendanceService.myMonth(USERS.employee, { month: "2026-12" });

    // Assert
    expect(sheet.rows[0].marks.filter((m) => m.mark !== null)).toEqual([]);
    expect(sheet.rows[0].totals).toMatchObject({ absent: 0 });
    expect(sheet.kpis).toMatchObject({
      workingDaysSoFar: 1, daysNoReport: 0, attendancePct: null, notStartedToday: 1,
    });
    expect(teamTodayRepository.countingStarts).toHaveBeenCalledWith(2, [30]);
    expect(mine.totals.absent).toBe(0);
  });
});
