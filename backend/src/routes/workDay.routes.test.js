/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
const request = require("supertest");

jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../services/companyModule.service");
jest.mock("../services/workDay.service");
jest.mock("../services/workDayEnd.service");
jest.mock("../services/workDayRead.service");
jest.mock("../services/workDayReview.service");
jest.mock("../services/teamToday.service");
jest.mock("../services/attendance.service");
jest.mock("../services/dayRules.service");

const db = require("../config/db");
const app = require("../app");
const companyModuleService = require("../services/companyModule.service");
const workDayService = require("../services/workDay.service");
const workDayEndService = require("../services/workDayEnd.service");
const workDayReadService = require("../services/workDayRead.service");
const workDayReviewService = require("../services/workDayReview.service");
const teamTodayService = require("../services/teamToday.service");
const attendanceService = require("../services/attendance.service");
const dayRulesService = require("../services/dayRules.service");
const { XHR, USERS, authCookie } = require("../../test/helpers/apiHarness");
const { DEFAULT_RULES } = require("../constants/dayRules");

function send(method, url, user = USERS.employee, body = undefined) {
  const req = request(app)[method](`/api/v1${url}`).set(XHR).set("Cookie", authCookie(user));
  return body === undefined ? req : req.send(body);
}

const DAY = { id: 5, status: "IN_PROGRESS" };
const RULES_BODY = {
  rules: { ...DEFAULT_RULES, weekOff: [0, 6, 0] },
  dayTypes: [{
    id: 1, name: "Field work", icon: "route", countsAs: "PRESENT", visitsExpected: true, locationNeeded: true, shownToReps: true, sortOrder: 1,
  }],
  travelModes: [{ name: "Bike", sortOrder: 1 }],
};

beforeEach(() => {
  db.reset();
  companyModuleService.isEnabled.mockResolvedValue(true);
  workDayService.getToday.mockResolvedValue({ date: "2026-12-17", day: null });
  workDayService.companions.mockResolvedValue([]);
  workDayService.start.mockResolvedValue(DAY);
  workDayEndService.end.mockResolvedValue({ ...DAY, status: "SUBMITTED" });
  workDayEndService.edit.mockResolvedValue({ ...DAY, status: "SUBMITTED" });
  workDayReadService.getDetail.mockResolvedValue({ ...DAY, visitList: [], history: [] });
  workDayReadService.listMine.mockResolvedValue({ items: [], total: 0 });
  workDayReadService.listForReview.mockResolvedValue({ items: [], total: 0, counts: {} });
  workDayReviewService.review.mockResolvedValue({ ...DAY, status: "APPROVED" });
  workDayReviewService.approveMany.mockResolvedValue({ approved: [5], skipped: [] });
  workDayReviewService.unlock.mockResolvedValue(DAY);
  teamTodayService.teamToday.mockResolvedValue({ rows: [] });
  attendanceService.teamMonth.mockResolvedValue({ rows: [] });
  attendanceService.myMonth.mockResolvedValue({ marks: [] });
  dayRulesService.getSettings.mockResolvedValue({ rules: DEFAULT_RULES });
  dayRulesService.saveSettings.mockResolvedValue({ rules: DEFAULT_RULES });
});

describe("/days for the person", () => {
  it("returns today and companions", async () => {
    // Act
    const today = await send("get", "/days/today");
    const people = await send("get", "/days/companions");

    // Assert
    expect(today.status).toBe(200);
    expect(today.body).toMatchObject({ success: true, data: { date: "2026-12-17" } });
    expect(people.status).toBe(200);
    expect(companyModuleService.isEnabled).toHaveBeenCalledWith(2, "DAILY_REPORTS");
  });

  it("starts a day (201) and says a leave day was sent", async () => {
    // Act
    const started = await send("post", "/days/start", USERS.employee, {
      dayTypeId: 1, latitude: 19.1, longitude: 72.9, companionIds: [20],
    });
    workDayService.start.mockResolvedValue({ ...DAY, status: "SUBMITTED" });
    const leave = await send("post", "/days/start", USERS.employee, { dayTypeId: 5, leaveReason: "Sick" });

    // Assert
    expect(started.status).toBe(201);
    expect(started.body.message).toBe("Day started.");
    expect(workDayService.start).toHaveBeenCalledWith(expect.objectContaining({ user: expect.objectContaining({ id: 30 }) }), expect.objectContaining({ dayTypeId: 1, companionIds: [20] }));
    expect(leave.body.message).toBe("Day sent.");
  });

  it.each([
    [{ latitude: 19.1 }, "dayTypeId"],
    [{ dayTypeId: 1, latitude: 19.1 }, "latitude: Send latitude and longitude together."],
    [{ dayTypeId: 1, companionIds: Array.from({ length: 11 }, (_, i) => i + 1) }, "companionIds"],
  ])("refuses the start body %p", async (body, message) => {
    // Act
    const res = await send("post", "/days/start", USERS.employee, body);

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.message).toContain(message);
    expect(workDayService.start).not.toHaveBeenCalled();
  });

  it("ends, edits and reads a day", async () => {
    // Act
    const ended = await send("post", "/days/5/end", USERS.employee, {
      latitude: 19.1, longitude: 72.9, kmReported: 12.5, stay: "HQ", missedReasons: [{ activityId: 11, reason: "Closed" }],
    });
    const edited = await send("patch", "/days/5", USERS.employee, { highlight: "Good" });
    const detail = await send("get", "/days/5");
    const mine = await send("get", "/days/mine?month=2026-12");

    // Assert
    expect(ended.status).toBe(200);
    expect(ended.body.message).toBe("Day ended and sent.");
    expect(workDayEndService.end.mock.calls[0][1]).toBe(5);
    expect(edited.body.message).toBe("Day saved.");
    expect(detail.body.data).toMatchObject({ id: 5, visitList: [] });
    expect(workDayReadService.getDetail).toHaveBeenCalledWith(expect.objectContaining({ id: 30 }), 5, undefined);
    expect(workDayReadService.listMine.mock.calls[0][1]).toEqual({ month: "2026-12", page: 1, pageSize: 15 });
    expect(mine.status).toBe(200);
  });

  it("refuses a bad month, stay or id", async () => {
    // Act
    const month = await send("get", "/days/mine?month=2026-13");
    const stay = await send("post", "/days/5/end", USERS.employee, { stay: "HOTEL" });
    const id = await send("get", "/days/abc");

    // Assert
    expect([month.status, stay.status, id.status]).toEqual([400, 400, 400]);
  });

  it("keeps an employee out of reviewing", async () => {
    // Act
    const review = await send("post", "/days/5/review", USERS.employee, { decision: "APPROVE" });
    const bulk = await send("post", "/days/approve", USERS.employee, { ids: [5] });
    const unlock = await send("post", "/days/5/unlock", USERS.employee, {});

    // Assert
    expect([review.status, bulk.status, unlock.status]).toEqual([403, 403, 403]);
    expect(workDayReviewService.review).not.toHaveBeenCalled();
  });

  it("refuses every /days route when the company does not have the module", async () => {
    // Arrange
    companyModuleService.isEnabled.mockResolvedValue(false);

    // Act
    const res = await send("get", "/days/today");

    // Assert
    expect(res.status).toBe(403);
    expect(res.body.errorCode).toBe("MODULE_DISABLED");
  });
});

describe("/days for reviewers", () => {
  it("lists, shows team today, reviews, bulk-approves and unlocks", async () => {
    // Act
    const list = await send("get", "/days?tab=NOT_SENT&flagged=true&dateFrom=2026-12-01&companyId=2", USERS.manager);
    const team = await send("get", "/days/team-today?date=2026-12-17&branchId=3", USERS.manager);
    const review = await send("post", "/days/5/review", USERS.manager, { decision: "SEND_BACK", note: "Fix km" });
    workDayReviewService.review.mockResolvedValue({ ...DAY, status: "APPROVED" });
    const approve = await send("post", "/days/5/review", USERS.superAdmin, { decision: "APPROVE", companyId: 2 });
    const bulk = await send("post", "/days/approve", USERS.superAdmin, { ids: [5], companyId: 2 });
    const unlock = await send("post", "/days/5/unlock", USERS.superAdmin, { companyId: 2 });

    // Assert
    expect(list.status).toBe(200);
    expect(workDayReadService.listForReview.mock.calls[0][1]).toEqual({
      tab: "NOT_SENT", flagged: true, dateFrom: "2026-12-01", companyId: 2, page: 1, pageSize: 15,
    });
    expect(teamTodayService.teamToday.mock.calls[0][1]).toEqual({ date: "2026-12-17", branchId: 3 });
    expect(team.status).toBe(200);
    expect(review.status).toBe(200);
    expect(workDayReviewService.review.mock.calls[0][2]).toEqual({ decision: "SEND_BACK", note: "Fix km" });
    expect(approve.body.message).toBe("Approved.");
    expect(workDayReviewService.review.mock.calls[1][2]).toEqual({ decision: "APPROVE", companyId: 2 });
    expect(bulk.body).toMatchObject({ data: { approved: [5] }, message: "1 approved." });
    expect(workDayReviewService.approveMany.mock.calls[0].slice(1)).toEqual([[5], 2]);
    expect(unlock.body.message).toBe("Day unlocked.");
    expect(workDayReviewService.unlock.mock.calls[0].slice(1)).toEqual([5, 2]);
  });

  it("names the send-back message and needs a note to send back", async () => {
    // Arrange
    workDayReviewService.review.mockResolvedValue({ ...DAY, status: "SENT_BACK" });

    // Act
    const noNote = await send("post", "/days/5/review", USERS.manager, { decision: "SEND_BACK" });
    const back = await send("post", "/days/5/review", USERS.manager, { decision: "SEND_BACK", note: "x" });

    // Assert
    expect(noNote.status).toBe(400);
    expect(noNote.body.message).toContain("note");
    expect(back.body.message).toBe("Sent back.");
  });

  it("unlocks with the company in the query as well", async () => {
    // Act
    await send("post", "/days/5/unlock?companyId=2", USERS.superAdmin, {});

    // Assert
    expect(workDayReviewService.unlock.mock.calls[0][2]).toBe("2");
  });
});

describe("/attendance and /day-rules", () => {
  it("returns the team sheet and one's own month", async () => {
    // Act
    const team = await send("get", "/attendance?month=2026-12&branchId=2", USERS.manager);
    const mine = await send("get", "/attendance/mine?month=2026-12");

    // Assert
    expect(team.status).toBe(200);
    expect(attendanceService.teamMonth.mock.calls[0][1]).toEqual({ month: "2026-12", branchId: 2 });
    expect(mine.status).toBe(200);
    expect(companyModuleService.isEnabled).toHaveBeenCalledWith(2, "ATTENDANCE");
  });

  it("lets anyone of the company read the rules and only admins save them", async () => {
    // Act
    const read = await send("get", "/day-rules");
    const byEmployee = await send("put", "/day-rules", USERS.employee, RULES_BODY);
    const byAdmin = await send("put", "/day-rules", USERS.admin, RULES_BODY);
    await send("put", "/day-rules?companyId=4", USERS.superAdmin, RULES_BODY);
    const noCompany = await send("get", "/day-rules", USERS.superAdmin);

    // Assert
    expect(read.status).toBe(200);
    expect(dayRulesService.getSettings).toHaveBeenCalledWith(2);
    expect(byEmployee.status).toBe(403);
    expect(byAdmin.status).toBe(200);
    expect(byAdmin.body.message).toBe("Rules saved.");
    const [ctx, body] = dayRulesService.saveSettings.mock.calls[0];
    expect(ctx).toMatchObject({ companyId: 2, userId: 10 });
    expect(body.rules.weekOff).toEqual([0, 6]);
    expect(dayRulesService.saveSettings.mock.calls[1][0].companyId).toBe(4);
    expect(noCompany.status).toBe(400);
    expect(noCompany.body.errorCode).toBe("COMPANY_REQUIRED");
  });

  it("refuses a half day longer than a full day and a bad time", async () => {
    // Act
    const half = await send("put", "/day-rules", USERS.admin, {
      ...RULES_BODY, rules: { ...RULES_BODY.rules, halfDayMinutes: 500 },
    });
    const time = await send("put", "/day-rules", USERS.admin, {
      ...RULES_BODY, rules: { ...RULES_BODY.rules, lateAfter: "25:00" },
    });

    // Assert
    expect(half.status).toBe(400);
    expect(half.body.message).toContain("A half day cannot be longer than a full day.");
    expect(time.status).toBe(400);
  });
});
