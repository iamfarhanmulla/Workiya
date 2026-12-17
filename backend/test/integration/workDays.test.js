/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const workDayService = require("../../src/services/workDay.service");
const workDayEndService = require("../../src/services/workDayEnd.service");
const workDayReadService = require("../../src/services/workDayRead.service");
const workDayReviewService = require("../../src/services/workDayReview.service");
const workDayClose = require("../../src/services/workDayClose.service");
const teamTodayService = require("../../src/services/teamToday.service");
const attendanceService = require("../../src/services/attendance.service");
const dayRulesService = require("../../src/services/dayRules.service");
const submissionService = require("../../src/services/submission.service");
const { USERS } = require("../helpers/apiHarness");

const COMPANY = 2;
const ctxOf = (user) => ({ user, ip: "10.0.0.1", userAgent: "integration-test" });
// Mumbai; the client sits ~3 km away from where the visit was reported.
const HOME = { latitude: 19.076, longitude: 72.8777 };
let db;
let refs;

async function fieldTypeId(code = "FIELD") {
  const { rows } = await db.query(
    "SELECT id FROM day_types WHERE company_id = @companyId AND code = @code",
    { companyId: COMPANY, code },
  );
  return rows[0].id;
}

async function plannedVisitToday(accountId, status = "Pending") {
  const { rows } = await db.query(`
    INSERT INTO activities (company_id, activity_type_id, account_id, assigned_to, assigned_by,
      title, status, due_at, source, plan_month)
    VALUES (2, @typeId, @accountId, 30, 20, 'Visit', @status,
      ((now() AT TIME ZONE 'Asia/Kolkata')::date + time '18:00') AT TIME ZONE 'Asia/Kolkata',
      'PLAN', date_trunc('month', (now() AT TIME ZONE 'Asia/Kolkata'))::date)
    RETURNING id`, { typeId: refs.typeId, accountId, status });
  return rows[0].id;
}

async function reportVisit(activityId, point) {
  await db.query(`
    INSERT INTO submissions (company_id, activity_id, submitted_by, check_in_at,
      check_in_latitude, check_in_longitude, check_out_at, review_status)
    VALUES (2, @activityId, 30, now() - interval '20 minutes', @latitude, @longitude,
      now() - interval '5 minutes', 'Pending')`, { activityId, ...point });
  await db.query("UPDATE activities SET status = 'Completed' WHERE id = @activityId", { activityId });
}

beforeAll(async () => {
  db = await useTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

beforeEach(async () => {
  await seedBasics();
  const type = await db.query(`INSERT INTO activity_types (company_id, code, name, requires_check_in)
    VALUES (2, 'VISIT', 'Visit', false) RETURNING id`);
  const ct = await db.query(`INSERT INTO client_types (company_id, code, singular, plural)
    VALUES (2, 'SHOP', 'Shop', 'Shops') RETURNING id`);
  const accounts = await db.query(`INSERT INTO accounts (company_id, name, latitude, longitude, client_type_id)
    VALUES (2, 'Alpha Store', 19.1, 72.88, @ct), (2, 'Beta Store', 19.0761, 72.8778, @ct)
    RETURNING id`, { ct: ct.rows[0].id });
  refs = { typeId: type.rows[0].id, alpha: accounts.rows[0].id, beta: accounts.rows[1].id };
});

describe("a person's day", () => {
  it("adds the built-in day types lazily and starts, reports and sends a field day", async () => {
    // Arrange
    const today = await workDayService.getToday(USERS.employee);
    const planned = await plannedVisitToday(refs.alpha);
    const notDone = await plannedVisitToday(refs.beta);
    await reportVisit(planned, { latitude: 19.076, longitude: 72.8777 });

    // Act
    const started = await workDayService.start(ctxOf(USERS.employee), {
      dayTypeId: await fieldTypeId(), companionIds: [20], ...HOME,
    });
    const again = await workDayService.start(ctxOf(USERS.employee), {
      dayTypeId: await fieldTypeId(), ...HOME,
    }).catch((err) => err);
    const noReason = await workDayEndService.end(ctxOf(USERS.employee), started.id, HOME)
      .catch((err) => err);
    const sent = await workDayEndService.end(ctxOf(USERS.employee), started.id, {
      ...HOME, kmReported: 12, stay: "HQ", missedReasons: [{ activityId: notDone, reason: "Shop closed" }],
    });

    // Assert
    expect(today.dayTypes.map((t) => t.code)).toEqual(["FIELD", "MEETING", "OFFICE", "TRAINING", "LEAVE", "HOLIDAY"]);
    expect(today.travelModes.map((m) => m.name)).toEqual(["Bike", "Car", "Public transport"]);
    expect(today.day).toBeNull();
    expect(started).toMatchObject({ status: "IN_PROGRESS", companions: [{ id: 20 }], canSend: true });
    expect(again.errorCode).toBe("DAY_ALREADY_STARTED");
    expect(noReason.errorCode).toBe("VALIDATION_FAILED");
    expect(sent).toMatchObject({
      status: "SUBMITTED",
      kmReported: 12,
      km: 12,
      kmEdited: true,
      stay: "HQ",
      canEdit: true,
      visits: {
        done: 1,
        planned: 2,
        plannedDone: 1,
        extra: 0,
        missed: 1,
        byType: [{
          code: "SHOP", singular: "Shop", plural: "Shops", count: 1,
        }],
      },
    });
    expect(sent.kmAuto).toBe(0);
    expect(sent.flags.map((f) => f.code)).toEqual(expect.arrayContaining(["FAR_VISIT", "PLAN_MISSED", "KM_EDITED"]));
  });

  it("sends a leave day at once without location", async () => {
    // Act
    const day = await workDayService.start(ctxOf(USERS.employee), {
      dayTypeId: (await workDayService.getToday(USERS.employee)).dayTypes.find((t) => t.code === "LEAVE").id,
      leaveReason: "Sick",
    });
    const mine = await attendanceService.myMonth(USERS.employee, {});

    // Assert
    expect(day).toMatchObject({ status: "SUBMITTED", leaveReason: "Sick", workedMinutes: null });
    expect(mine.marks.find((m) => m.date === day.date)).toMatchObject({ mark: "L", dayId: day.id });
  });

  it("refuses a field day without location", async () => {
    // Arrange
    await workDayService.getToday(USERS.employee);

    // Act
    const error = await workDayService.start(ctxOf(USERS.employee), { dayTypeId: await fieldTypeId() })
      .catch((err) => err);

    // Assert
    expect(error.errorCode).toBe("LOCATION_REQUIRED");
  });

  it("closes a day left open and asks to send it before starting today", async () => {
    // Arrange
    await workDayService.getToday(USERS.employee);
    const { rows } = await db.query(`
      INSERT INTO work_days (company_id, user_id, work_date, day_type_id, status, started_at,
        start_latitude, start_longitude)
      VALUES (2, 30, (now() AT TIME ZONE 'Asia/Kolkata')::date - 1, @typeId, 'IN_PROGRESS',
        now() - interval '1 day', 19.07, 72.87)
      RETURNING id`, { typeId: await fieldTypeId() });

    // Act
    const closed = await workDayClose.autoCloseAll();
    const blocked = await workDayService.start(ctxOf(USERS.employee), { dayTypeId: await fieldTypeId(), ...HOME })
      .catch((err) => err);
    const today = await workDayService.getToday(USERS.employee);
    const sent = await workDayEndService.end(ctxOf(USERS.employee), rows[0].id, {});

    // Assert
    expect(closed).toEqual({ closed: 1, companies: 1 });
    expect(blocked.errorCode).toBe("DAY_PENDING_PREVIOUS");
    expect(today.pending).toHaveLength(1);
    expect(today.pending[0]).toMatchObject({
      status: "AUTO_CLOSED", autoClosed: true, kmAuto: 0, canSend: true,
    });
    expect(sent).toMatchObject({ status: "SUBMITTED", autoClosed: true });
    expect(sent.flags.map((f) => f.code)).toEqual(expect.arrayContaining(["AUTO_CLOSED", "LATE"]));
  });
});

describe("review", () => {
  async function sentDay() {
    await workDayService.getToday(USERS.employee);
    const day = await workDayService.start(ctxOf(USERS.employee), { dayTypeId: await fieldTypeId(), ...HOME });
    return workDayEndService.end(ctxOf(USERS.employee), day.id, HOME);
  }

  it("lists the team's days by tab, sends one back, takes the fix and approves it", async () => {
    // Arrange
    const day = await sentDay();

    // Act
    const list = await workDayReadService.listForReview(USERS.manager, { tab: "TO_REVIEW", page: 1, pageSize: 15 });
    const flagged = await workDayReadService.listForReview(USERS.manager, {
      tab: "ALL", flagged: true, page: 1, pageSize: 15,
    });
    const back = await workDayReviewService.review(ctxOf(USERS.manager), day.id, { decision: "SEND_BACK", note: "Add the areas" });
    const fixed = await workDayEndService.edit(ctxOf(USERS.employee), day.id, { highlight: "Good day" });
    const bulk = await workDayReviewService.approveMany(ctxOf(USERS.manager), [day.id, 999]);
    const self = await workDayReviewService.review(ctxOf(USERS.employee), day.id, { decision: "APPROVE" })
      .catch((err) => err);
    const detail = await workDayReadService.getDetail(USERS.admin, day.id);

    // Assert
    expect(list.items.map((d) => d.id)).toEqual([day.id]);
    expect(list.counts).toMatchObject({ TO_REVIEW: 1, ALL: 1, APPROVED: 0 });
    expect(list.items[0].canReview).toBe(true);
    expect(flagged.total).toBeLessThanOrEqual(1);
    expect(back).toMatchObject({ status: "SENT_BACK", reviewNote: "Add the areas", reviewedBy: { id: 20 } });
    expect(fixed).toMatchObject({ status: "SUBMITTED", highlight: "Good day" });
    expect(bulk).toEqual({ approved: [day.id], skipped: [{ id: 999, reason: "Daily report not found." }] });
    expect(self.errorCode).toBe("FORBIDDEN");
    expect(detail.status).toBe("APPROVED");
    expect(detail.history.map((h) => h.event)).toEqual(["STARTED", "ENDED", "SENT", "SENT_BACK", "SENT", "APPROVED"]);
    expect(detail.visitList).toEqual([]);
  });

  it("shows team today and the attendance sheet for the manager", async () => {
    // Arrange
    await sentDay();

    // Act
    const team = await teamTodayService.teamToday(USERS.manager, {});
    const sheet = await attendanceService.teamMonth(USERS.manager, {});
    const companyWide = await attendanceService.teamMonth(USERS.superAdmin, { companyId: COMPANY });

    // Assert
    expect(team.rows).toHaveLength(1);
    expect(team.rows[0]).toMatchObject({ user: { id: 30 }, status: "REPORT_SENT" });
    expect(team.kpis).toMatchObject({
      team: 1, started: 1, reportsSent: 1, notStarted: 0,
    });
    expect(sheet.rows.map((r) => r.user.id)).toEqual([30]);
    expect(sheet.kpis.teamSize).toBe(1);
    expect(companyWide.rows.map((r) => r.user.id).sort()).toEqual([20, 30]);
  });
});

describe("rules and visit companions", () => {
  it("saves rules, a custom day type and travel modes, keeping history", async () => {
    // Arrange
    const before = await dayRulesService.getSettings(COMPANY);
    const settingsCtx = {
      companyId: COMPANY, userId: 10, ip: null, userAgent: "it",
    };

    // Act
    const after = await dayRulesService.saveSettings(settingsCtx, {
      rules: { ...before.rules, weekOff: [0, 6], lateAfter: "09:45" },
      dayTypes: [...before.dayTypes.filter((t) => t.code !== "TRAINING"), {
        name: "Stock day", icon: "warehouse", countsAs: "PRESENT", visitsExpected: true, locationNeeded: true, shownToReps: false, sortOrder: 7,
      }],
      travelModes: [{ id: before.travelModes[0].id, name: "Motorbike", sortOrder: 1 }],
    });
    const history = await db.query("SELECT count(*)::int AS n FROM travel_modes WHERE company_id = 2 AND is_deleted");

    // Assert
    expect(after.rules).toMatchObject({ weekOff: [0, 6], lateAfter: "09:45" });
    expect(after.dayTypes.map((t) => t.name)).toContain("Training");
    expect(after.dayTypes.find((t) => t.name === "Stock day")).toMatchObject({ code: null, shownToReps: false });
    expect(after.travelModes).toEqual([{ id: before.travelModes[0].id, name: "Motorbike", sortOrder: 1 }]);
    expect(history.rows[0].n).toBe(2);
  });

  it("stores who came along on a visit with the report", async () => {
    // Arrange
    const activityId = await plannedVisitToday(refs.alpha, "InProgress");

    // Act
    const report = await submissionService.createSubmission(ctxOf(USERS.employee), activityId, {
      checkInAtUtc: new Date(Date.now() - 60000).toISOString(), checkInLatitude: 19.1, checkInLongitude: 72.88, companionIds: [20],
    });
    const wrong = await submissionService.createSubmission(ctxOf(USERS.employee), activityId, { companionIds: [40] })
      .catch((err) => err);
    const { rows } = await db.query("SELECT user_id FROM submission_companions WHERE submission_id = @id", { id: report.id });

    // Assert
    expect(rows).toEqual([{ user_id: 20 }]);
    expect(wrong.status).toBeGreaterThanOrEqual(400);
  });
});

describe("attendance start, all of one's days, km so far and custom leave types", () => {
  // A sent, approved field day `daysAgo` days before the company's today.
  async function pastDay(daysAgo) {
    const { rows } = await db.query(`
      INSERT INTO work_days (company_id, user_id, work_date, day_type_id, status, started_at,
        ended_at, submitted_at)
      SELECT 2, 30, t.d, @typeId, 'APPROVED', (t.d + time '09:00') AT TIME ZONE 'Asia/Kolkata',
        (t.d + time '18:00') AT TIME ZONE 'Asia/Kolkata', (t.d + time '18:10') AT TIME ZONE 'Asia/Kolkata'
      FROM (SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date - @daysAgo::int AS d) t
      RETURNING id, to_char(work_date, 'YYYY-MM-DD') AS date`, { typeId: await fieldTypeId(), daysAgo });
    return rows[0];
  }

  it("leaves dates before the first daily report or before joining blank", async () => {
    // Arrange (the employee joined long ago; the manager joined today)
    await workDayService.getToday(USERS.employee);
    await db.query("UPDATE users SET created_at = now() - interval '400 days' WHERE id = 30");
    const first = await pastDay(3);

    // Act
    const sheet = await attendanceService.teamMonth(USERS.admin, { month: first.date.slice(0, 7) });

    // Assert
    const marksOf = (id) => sheet.rows.find((r) => r.user.id === id).marks;
    const mine = marksOf(30);
    expect(mine.find((m) => m.date === first.date).mark).toBe("P");
    mine.filter((m) => m.date < first.date).forEach((m) => expect(m.mark).toBeNull());
    const counted = sheet.dates.filter((d) => d.date > first.date && !d.future && !d.today && !d.weekOff);
    counted.forEach((d) => expect(mine.find((m) => m.date === d.date).mark).toBe("A"));
    marksOf(20).filter((m) => m.mark !== null).forEach((m) => expect(["WO", "TODAY"]).toContain(m.mark));
    expect(marksOf(20).some((m) => m.mark === "A")).toBe(false);
  });

  it("lists all of one's days across months, newest first, when no month is given", async () => {
    // Arrange
    await workDayService.getToday(USERS.employee);
    const old = await pastDay(45);
    const recent = await pastDay(2);

    // Act
    const all = await workDayReadService.listMine(USERS.employee, { page: 1, pageSize: 15 });
    const oneMonth = await workDayReadService.listMine(USERS.employee, { month: old.date.slice(0, 7), page: 1, pageSize: 15 });

    // Assert
    expect(all.items.map((d) => d.id)).toEqual([recent.id, old.id]);
    expect(all.total).toBe(2);
    expect(oneMonth.items.map((d) => d.id)).toContain(old.id);
    if (recent.date.slice(0, 7) !== old.date.slice(0, 7)) expect(oneMonth.items.map((d) => d.id)).not.toContain(recent.id);
  });

  it("shows an open day's km so far, worked out from the start and the visits", async () => {
    // Arrange
    await workDayService.getToday(USERS.employee);
    const day = await workDayService.start(ctxOf(USERS.employee), { dayTypeId: await fieldTypeId(), ...HOME });
    const planned = await plannedVisitToday(refs.alpha);
    await reportVisit(planned, { latitude: 19.1, longitude: 72.88 });

    // Act
    const detail = await workDayReadService.getDetail(USERS.employee, day.id);
    const today = await workDayService.getToday(USERS.employee);

    // Assert
    expect(detail.status).toBe("IN_PROGRESS");
    expect(detail.kmAuto).toBeGreaterThan(2);
    expect(detail.km).toBe(detail.kmAuto);
    expect(today.day.kmAuto).toBe(detail.kmAuto);
    expect(today.kmSoFar).toBe(detail.kmAuto);
  });

  it("sends a custom leave type set to need location without one", async () => {
    // Arrange
    await workDayService.getToday(USERS.employee);
    const { rows } = await db.query(`
      INSERT INTO day_types (company_id, name, icon, counts_as, visits_expected, location_needed, shown_to_reps, sort_order)
      VALUES (2, 'Comp off', 'beach_access', 'LEAVE', true, true, true, 9) RETURNING id`);

    // Act
    const day = await workDayService.start(ctxOf(USERS.employee), { dayTypeId: rows[0].id });

    // Assert
    expect(day).toMatchObject({ status: "SUBMITTED", dayType: { name: "Comp off", countsAs: "LEAVE" } });
  });
});
