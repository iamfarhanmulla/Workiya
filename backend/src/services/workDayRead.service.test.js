/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
jest.mock("../repositories/workDayList.repository");
jest.mock("../repositories/workDayVisits.repository");
jest.mock("../repositories/workDayHistory.repository");
jest.mock("./dayContext", () => ({
  ...jest.requireActual("./dayContext"), dayContext: jest.fn(),
}));
jest.mock("./dayAccess", () => ({
  ...jest.requireActual("./dayAccess"), viewableDay: jest.fn(),
}));

const listRepository = require("../repositories/workDayList.repository");
const visitsRepository = require("../repositories/workDayVisits.repository");
const historyRepository = require("../repositories/workDayHistory.repository");
const { dayContext } = require("./dayContext");
const { viewableDay } = require("./dayAccess");
const service = require("./workDayRead.service");
const { USERS } = require("../../test/helpers/apiHarness");
const { dayRow, dayCtx, MANAGER } = require("../../test/helpers/workDayFixtures");

const VISIT_ROW = {
  submission_id: 40,
  activity_id: 11,
  at: new Date("2026-12-17T05:00:00Z"),
  client_id: 3,
  client_name: "Alpha Store",
  client_type: "Shop",
  client_category: "A",
  area_name: "Andheri",
  check_in_latitude: 19.1,
  check_in_longitude: 72.9,
  minutes: 25,
  distance_m: 640,
  far: true,
  planned: true,
  done: true,
  outcome: "Ordered",
  reason: null,
  companions: [MANAGER],
  has_saved_location: true,
  location_request: { id: 77, kind: "MOVE", status: "PENDING" },
};

beforeEach(() => {
  dayContext.mockResolvedValue(dayCtx());
});

describe("workDayRead.service getDetail", () => {
  it("returns the day with its visits and timeline", async () => {
    // Arrange
    const row = dayRow({ user_id: 31 });
    viewableDay.mockResolvedValue({ ctx: dayCtx(), row, access: { canView: true, mayReview: true } });
    visitsRepository.visitList.mockResolvedValue([VISIT_ROW, {
      activity_id: 12, client_name: "Beta", planned: true, done: false, reason: "Closed",
    }]);
    historyRepository.auditEntries.mockResolvedValue([]);

    // Act
    const day = await service.getDetail(USERS.manager, 5, 2);

    // Assert
    expect(viewableDay).toHaveBeenCalledWith(USERS.manager, 5, 2);
    expect(visitsRepository.visitList).toHaveBeenCalledWith(2, 5, 500);
    expect(historyRepository.auditEntries).toHaveBeenCalledWith(2, 5, row.started_at);
    expect(day.visitList).toEqual([
      {
        submissionId: 40,
        activityId: 11,
        time: "2026-12-17T05:00:00.000Z",
        client: {
          id: 3, name: "Alpha Store", typeName: "Shop", category: "A", listStatus: null,
        },
        clientPending: false,
        clientRejected: false,
        area: "Andheri",
        checkIn: { latitude: 19.1, longitude: 72.9 },
        minutes: 25,
        distanceM: 640,
        far: true,
        planned: true,
        done: true,
        offPlan: false,
        outcome: "Ordered",
        reason: null,
        companions: [MANAGER],
        hasSavedLocation: true,
        locationRequest: { id: 77, kind: "MOVE", status: "PENDING" },
      },
      {
        submissionId: null,
        activityId: 12,
        time: null,
        client: {
          id: null, name: "Beta", typeName: null, category: null, listStatus: null,
        },
        clientPending: false,
        clientRejected: false,
        area: null,
        checkIn: null,
        minutes: null,
        distanceM: null,
        far: false,
        planned: true,
        done: false,
        offPlan: false,
        outcome: null,
        reason: "Closed",
        companions: [],
        hasSavedLocation: false,
        locationRequest: null,
      },
    ]);
    expect(day.history.map((h) => h.event)).toEqual(["STARTED"]);
    expect(day.id).toBe(5);
    expect(day.kmAuto).toBeGreaterThan(0);
    expect(day.km).toBe(day.kmAuto);
  });

  it("keeps the stored km of a day that has ended", async () => {
    // Arrange
    const row = dayRow({ status: "SUBMITTED", km_auto: "7.5", ended_at: new Date("2026-12-17T12:00:00Z") });
    viewableDay.mockResolvedValue({ ctx: dayCtx(), row, access: { canView: true, mayReview: false } });
    visitsRepository.visitList.mockResolvedValue([VISIT_ROW]);
    historyRepository.auditEntries.mockResolvedValue([]);

    // Act
    const day = await service.getDetail(USERS.employee, 5);

    // Assert
    expect(day.kmAuto).toBe(7.5);
  });

  it("marks done visits outside the plan of the day when the person has an approved plan", async () => {
    // Arrange
    const row = dayRow({ tp_approved: true, done: 2, done_planned: 1 });
    viewableDay.mockResolvedValue({ ctx: dayCtx(), row, access: { canView: true, mayReview: false } });
    visitsRepository.visitList.mockResolvedValue([VISIT_ROW, { ...VISIT_ROW, activity_id: 13, planned: false }]);
    historyRepository.auditEntries.mockResolvedValue([]);

    // Act
    const day = await service.getDetail(USERS.employee, 5);
    viewableDay.mockResolvedValue({ ctx: dayCtx({ flagOffPlan: false }), row, access: { canView: true } });
    const unflagged = await service.getDetail(USERS.employee, 5);

    // Assert
    expect(day.visitList.map((v) => v.offPlan)).toEqual([false, true]);
    expect(day.visits.offPlan).toBe(1);
    expect(unflagged.visitList.map((v) => v.offPlan)).toEqual([false, false]);
  });
});

describe("workDayRead.service lists", () => {
  it("lists all of the person's days when no month is given, else that month", async () => {
    // Arrange
    listRepository.listMine.mockResolvedValue({ total: 1, rows: [dayRow()] });

    // Act
    const page = await service.listMine(USERS.employee, { page: 1, pageSize: 15 });
    await service.listMine(USERS.employee, { month: "2026-02", page: 2, pageSize: 15 });

    // Assert
    expect(listRepository.listMine).toHaveBeenNthCalledWith(1, {
      companyId: 2, userId: 30, from: null, to: null, farMeters: 500,
    }, { page: 1, pageSize: 15 });
    expect(listRepository.listMine.mock.calls[1][0]).toMatchObject({ from: "2026-02-01", to: "2026-02-28" });
    expect(page).toMatchObject({
      total: 1, page: 1, pageSize: 15, items: [{ id: 5 }],
    });
  });

  it("lists a manager's team for review with tab counts", async () => {
    // Arrange
    listRepository.listForReview.mockResolvedValue({
      total: 1, rows: [dayRow({ status: "SUBMITTED" })], counts: { TO_REVIEW: 1, ALL: 3 },
    });

    // Act
    const page = await service.listForReview(USERS.manager, {
      tab: "TO_REVIEW", flagged: true, page: 1, pageSize: 15,
    });

    // Assert
    const [params, filters, paging] = listRepository.listForReview.mock.calls[0];
    expect(params).toEqual({ teamManagerId: 20, teamCompanyId: 2 });
    expect(filters).toMatchObject({
      companyId: 2, tab: "TO_REVIEW", flagged: true, today: "2026-12-17", farMeters: 500, lateAfter: "10:30", flagOffPlan: true,
    });
    expect(filters.scopeSql).toMatch(/user_team/);
    expect(paging).toEqual({ page: 1, pageSize: 15 });
    expect(page).toMatchObject({ total: 1, counts: { TO_REVIEW: 1 }, items: [{ canReview: true }] });
  });

  it("asks the Super Admin to pick a company for the list", async () => {
    // Act
    const run = service.listForReview(USERS.superAdmin, { tab: "ALL", page: 1, pageSize: 15 });

    // Assert
    await expect(run).rejects.toMatchObject({ errorCode: "COMPANY_REQUIRED" });
  });
});
