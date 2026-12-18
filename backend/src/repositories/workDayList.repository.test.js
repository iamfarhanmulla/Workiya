/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const { rows } = require("../../test/helpers/mockDb");
const listRepository = require("./workDayList.repository");
const historyRepository = require("./workDayHistory.repository");
const closeRepository = require("./workDayClose.repository");
const teamRepository = require("./teamToday.repository");

const FILTERS = {
  companyId: 2, scopeSql: "w.user_id <> @scopeViewerId", today: "2026-12-17", farMeters: 500, lateAfter: "10:30",
};

beforeEach(() => db.reset());

describe("workDayList.repository", () => {
  it("lists one tab with every filter and counts every tab", async () => {
    // Arrange
    db.reset([rows({ total: 1 }), rows({ id: 5 }), rows({ TO_REVIEW: 1, ALL: 4 })]);

    // Act
    const page = await listRepository.listForReview({ scopeViewerId: 20 }, {
      ...FILTERS, tab: "NOT_SENT", dateFrom: "2026-12-01", dateTo: "2026-12-17", branchId: 3, dayTypeId: 1, flagged: true, search: "eve%",
    }, { page: 1, pageSize: 15 });

    // Assert
    expect(page).toEqual({ total: 1, rows: [{ id: 5 }], counts: { TO_REVIEW: 1, ALL: 4 } });
    const [count, list, counts] = db.statements();
    expect(count.text).toMatch(/w\.status = 'AUTO_CLOSED'/);
    expect(list.text).toMatch(/w\.auto_closed/);
    expect(list.text).toMatch(/ILIKE @search/);
    expect(list.text).toMatch(/@flagOffPlan::boolean AND EXISTS \(SELECT 1 FROM tour_programs tp/);
    expect(list.params).toMatchObject({
      flagOffPlan: true, scopeViewerId: 20, companyId: 2, dateFrom: "2026-12-01", branchId: 3, dayTypeId: 1, search: "%eve\\%%", offset: 0, pageSize: 15,
    });
    expect(counts.text).toMatch(/count\(\*\) FILTER \(WHERE w\.status = 'SUBMITTED'\)::int AS "TO_REVIEW"/);
    expect(counts.text).not.toMatch(/w\.status = 'AUTO_CLOSED' OR \(w\.status = 'IN_PROGRESS'[^)]*\)\) AND/);
  });

  it("lists without optional filters", async () => {
    // Arrange
    db.reset([rows({ total: 0 }), rows(), rows({ ALL: 0 })]);

    // Act
    await listRepository.listForReview({ scopeViewerId: 20 }, { ...FILTERS, tab: "ALL", branchId: null }, { page: 2, pageSize: 15 });

    // Assert
    const [, list] = db.statements();
    expect(list.params).not.toHaveProperty("branchId");
    expect(list.params.flagOffPlan).toBe(true);
    expect(list.params.offset).toBe(15);
    expect(listRepository.TAB_KEYS).toEqual(["TO_REVIEW", "SENT_BACK", "APPROVED", "NOT_SENT", "ALL"]);
  });

  it("lists a person's own month", async () => {
    // Arrange
    db.reset([rows({ total: 1 }), rows({ id: 5 })]);

    // Act
    const page = await listRepository.listMine({
      companyId: 2, userId: 30, from: "2026-12-01", to: "2026-12-31", farMeters: 500,
    }, { page: 1, pageSize: 15 });

    // Assert
    expect(page).toEqual({ total: 1, rows: [{ id: 5 }] });
    expect(db.statements()[1].text).toMatch(/BETWEEN @from::date AND @to::date/);
  });

  it("lists all of a person's days, newest first, when no month is given", async () => {
    // Arrange
    db.reset([rows({ total: 2 }), rows({ id: 6 }, { id: 5 })]);

    // Act
    const page = await listRepository.listMine({ companyId: 2, userId: 30, farMeters: 500 }, {
      page: 1, pageSize: 15,
    });

    // Assert
    expect(page).toEqual({ total: 2, rows: [{ id: 6 }, { id: 5 }] });
    expect(db.statements()[1].text).not.toMatch(/BETWEEN/);
    expect(db.statements()[1].text).toMatch(/ORDER BY w.work_date DESC/);
    expect(db.statements()[1].params).not.toHaveProperty("from");
  });
});

describe("workDayHistory and workDayClose repositories", () => {
  it("reads a day's audit entries since it started", async () => {
    // Arrange
    const since = new Date("2026-12-17T03:00:00Z");
    db.reset([rows({ event_type: "DAY_STARTED" })]);

    // Act
    const entries = await historyRepository.auditEntries(2, 5, since);

    // Assert
    expect(entries).toEqual([{ event_type: "DAY_STARTED" }]);
    expect(db.statements()[0].params).toEqual({ companyId: 2, dayId: "5", since });
  });

  it("closes stale open days and stores their km", async () => {
    // Arrange
    db.reset([rows({ id: 1, company_id: 2 })]);

    // Act
    const closed = await closeRepository.closeStale({ companyId: 2, userId: 30, defaultCloseAt: "23:59" });
    await closeRepository.setKmAuto(2, []);
    await closeRepository.setKmAuto(2, [{ id: 1, km: 3.4 }]);
    await closeRepository.closeStale({ defaultCloseAt: "23:59" });

    // Assert
    expect(closed).toEqual([{ id: 1, company_id: 2 }]);
    const [close, km, all] = db.statements();
    expect(close.text).toMatch(/status = 'AUTO_CLOSED', auto_closed = true/);
    expect(close.text).toMatch(/COALESCE\(r\.auto_close_at, @defaultCloseAt::time\)/);
    expect(close.params).toEqual({ companyId: 2, userId: 30, defaultCloseAt: "23:59" });
    expect(km.params).toEqual({ companyId: 2, rows: JSON.stringify([{ id: 1, km: 3.4 }]) });
    expect(all.params).toEqual({ companyId: null, userId: null, defaultCloseAt: "23:59" });
  });
});

describe("teamToday.repository", () => {
  it("reads the team on a date, the people of a sheet and their days", async () => {
    // Arrange
    db.reset([rows({ user_id: 30 }), rows({ user_id: 30 }), rows({ id: 1 })]);

    // Act
    const team = await teamRepository.teamOnDate({ scopeViewerId: 10 }, {
      companyId: 2, date: "2026-12-17", scopeSql: "u.id <> @scopeViewerId",
    });
    const people = await teamRepository.people({}, { companyId: 2, branchId: 3, scopeSql: "TRUE" });
    const none = await teamRepository.daysBetween(2, [], "2026-12-01", "2026-12-31");
    const days = await teamRepository.daysBetween(2, [30], "2026-12-01", "2026-12-31");

    // Assert
    expect(team).toEqual([{ user_id: 30 }]);
    expect(people).toEqual([{ user_id: 30 }]);
    expect(none).toEqual([]);
    expect(days).toEqual([{ id: 1 }]);
    const [teamCall, peopleCall, daysCall] = db.statements();
    expect(teamCall.params).toEqual({
      scopeViewerId: 10, companyId: 2, date: "2026-12-17", branchId: null,
    });
    expect(teamCall.text).toMatch(/LEFT JOIN work_days w/);
    expect(peopleCall.params).toEqual({ companyId: 2, branchId: 3 });
    expect(daysCall.params).toEqual({
      companyId: 2, userIds: [30], from: "2026-12-01", to: "2026-12-31",
    });
  });

  it("reads when attendance starts counting: the company's first day and each join date", async () => {
    // Arrange
    db.reset([rows(
      { user_id: 30, joined_on: "2026-06-01", tracking_start: "2026-12-10" },
      { user_id: 31, joined_on: "2026-12-14", tracking_start: "2026-12-10" },
    ), rows({ user_id: null, joined_on: null, tracking_start: null })]);

    // Act
    const starts = await teamRepository.countingStarts(2, [30, 31]);
    const none = await teamRepository.countingStarts(2, []);

    // Assert
    expect(starts.trackingStart).toBe("2026-12-10");
    expect([...starts.joinedOn]).toEqual([[30, "2026-06-01"], [31, "2026-12-14"]]);
    expect(none).toEqual({ trackingStart: null, joinedOn: new Map() });
    expect(db.statements()[0].text).toMatch(/min\(w\.work_date\)/);
    expect(db.statements()[0].params).toEqual({ companyId: 2, userIds: [30, 31] });
  });
});
