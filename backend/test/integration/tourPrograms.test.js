/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const mine = require("../../src/services/tourProgramMine.service");
const days = require("../../src/services/tourProgramDays.service");
const fill = require("../../src/services/tourProgramFill.service");
const sending = require("../../src/services/tourProgramSend.service");
const reviewService = require("../../src/services/tourReview.service");
const comments = require("../../src/services/tourComments.service");
const listService = require("../../src/services/tourProgramList.service");
const changes = require("../../src/services/tourChangeRequest.service");
const decisions = require("../../src/services/tourChangeDecide.service");
const rulesService = require("../../src/services/tourRules.service");
const { approvedDaysFor, tourRules } = require("../../src/services/tourProgramPlan");
const visitPlanRepository = require("../../src/repositories/visitPlan.repository");
const { requirePermission } = require("../../src/middleware/requirePermission");
const {
  addMonths, monthOf, monthDates, firstOf,
} = require("../../src/services/tourCalendar");
const { DEFAULT_TOUR_RULES } = require("../../src/constants/tourRules");
const { USERS } = require("../helpers/apiHarness");

const COMPANY = 2;
const ctxOf = (user) => ({ user, ip: "10.0.0.1", userAgent: "integration-test" });
const RULES_CTX = {
  companyId: COMPANY, userId: 10, ip: "10.0.0.1", userAgent: "integration-test",
};
let db;
let refs;
let cal;

async function calendar() {
  const { today } = await visitPlanRepository.companyClock(COMPANY);
  const month = addMonths(monthOf(today), 1);
  const dates = monthDates(month, { today, weekOff: [0] });
  return {
    today,
    month,
    work: dates.filter((d) => !d.weekOff).map((d) => d.date),
    sunday: dates.find((d) => d.weekOff).date,
  };
}

async function seedPlanData() {
  const type = await db.query("INSERT INTO activity_types (company_id, code, name) VALUES (2, 'VISIT', 'Visit') RETURNING id");
  const ct = await db.query("INSERT INTO client_types (company_id, code, singular, plural) VALUES (2, 'SHOP', 'Shop', 'Shops') RETURNING id");
  const cat = await db.query("INSERT INTO client_categories (company_id, client_type_id, name, visits_per_month, sort_order) VALUES (2, @ct, 'A', 2, 1) RETURNING id", { ct: ct.rows[0].id });
  const branch = await db.query("INSERT INTO branches (company_id, name) VALUES (2, 'North') RETURNING id");
  const areas = await db.query("INSERT INTO areas (company_id, branch_id, name) VALUES (2, @b, 'Hill'), (2, @b, 'Lake') RETURNING id", { b: branch.rows[0].id });
  const [hill, lake] = areas.rows.map((r) => r.id);
  const accounts = await db.query(`INSERT INTO accounts (company_id, name, latitude, longitude, client_type_id, category_id, area_id) VALUES
    (2, 'Alpha Store', 19.10, 72.88, @ct, @cat, @hill), (2, 'Beta Store', 19.11, 72.89, @ct, @cat, @hill),
    (2, 'Gamma Store', 19.12, 72.90, @ct, @cat, @lake), (2, 'Delta Store', 19.13, 72.91, @ct, @cat, @lake)
    RETURNING id`, {
    ct: ct.rows[0].id, cat: cat.rows[0].id, hill, lake,
  });
  const ids = accounts.rows.map((r) => r.id);
  await db.query("INSERT INTO account_assignments (company_id, account_id, user_id) SELECT 2, x, 30 FROM unnest(@ids::int[]) AS x", { ids });
  return {
    typeId: type.rows[0].id, categoryId: cat.rows[0].id, hill, lake, accounts: ids,
  };
}

async function fieldTypeId() {
  const { dayTypes } = await mine.getMine(USERS.employee, { month: cal.month });
  return dayTypes.find((t) => t.code === "FIELD").id;
}

async function planDay(date, accountIds, areaIds = [refs.hill]) {
  return days.saveDay(ctxOf(USERS.employee), date, { dayTypeId: await fieldTypeId(), areaIds, accountIds });
}

async function setRules(changes2) {
  await rulesService.saveSettings(RULES_CTX, { ...DEFAULT_TOUR_RULES, topCategoryIds: [], ...changes2 });
}

async function sendAndApprove() {
  await sending.send(ctxOf(USERS.employee), { month: cal.month });
  const { program } = await mine.getMine(USERS.employee, { month: cal.month });
  return reviewService.review(ctxOf(USERS.manager), program.id, { decision: "APPROVE" });
}

async function linkedActivities() {
  const { rows } = await db.query(`SELECT a.account_id, a.status, to_char(d.work_date, 'YYYY-MM-DD') AS date
    FROM activities a JOIN tour_program_days d ON d.id = a.tour_program_day_id
    WHERE a.company_id = 2 ORDER BY d.work_date, a.account_id`);
  return rows;
}

beforeAll(async () => {
  db = await useTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

beforeEach(async () => {
  await seedBasics();
  refs = await seedPlanData();
  cal = await calendar();
});

describe("planning and approval", () => {
  it("saves a draft, sends it, and approval creates PLAN visits and cancels generated ones", async () => {
    // Arrange
    const [d1, d2, d3] = cal.work;
    const generated = await db.query(`INSERT INTO activities (company_id, activity_type_id, account_id, assigned_to, assigned_by, title, status, due_at, source, plan_month)
      VALUES (2, @typeId, @acc, 30, 20, 'Visit', 'Pending', (@d::date + time '18:00') AT TIME ZONE 'Asia/Kolkata', 'PLAN', @pm::date) RETURNING id`, {
      typeId: refs.typeId, acc: refs.accounts[2], d: d3, pm: firstOf(cal.month),
    });

    // Act
    const saved = await planDay(d1, [refs.accounts[0], refs.accounts[1]]);
    await planDay(d2, [refs.accounts[0]]);
    const sent = await sending.send(ctxOf(USERS.employee), { month: cal.month });
    const approved = await reviewService.review(ctxOf(USERS.manager), sent.program.id, { decision: "APPROVE" });
    const generatedNow = await db.query("SELECT status FROM activities WHERE id = @id", { id: generated.rows[0].id });
    const helperRows = await approvedDaysFor(db, {
      companyId: COMPANY, userIds: [30], dateFrom: d1, dateTo: d2,
    });

    // Assert
    expect(saved.program).toMatchObject({ status: "DRAFT", canSend: true });
    expect(saved.program.days.find((d) => d.date === d1)).toMatchObject({ planned: true, visits: 2, areas: [{ id: refs.hill, name: "Hill" }] });
    expect(sent.program.status).toBe("SUBMITTED");
    expect(approved).toMatchObject({ status: "APPROVED", reviewedBy: { id: 20 } });
    expect(await linkedActivities()).toEqual([
      { account_id: refs.accounts[0], status: "Pending", date: d1 },
      { account_id: refs.accounts[1], status: "Pending", date: d1 },
      { account_id: refs.accounts[0], status: "Pending", date: d2 },
    ]);
    expect(generatedNow.rows[0].status).toBe("Cancelled");
    expect(helperRows).toEqual([
      {
        user_id: 30, work_date: d1, day_type_name: "Field work", area_names: ["Hill"], client_count: 2,
      },
      {
        user_id: 30, work_date: d2, day_type_name: "Field work", area_names: ["Hill"], client_count: 1,
      },
    ]);
    expect(approved.coverage).toMatchObject({ needed: 8, counted: 3, pct: 38 });
  });

  it("needs a note to send back, and the planner sends it again", async () => {
    // Arrange
    await planDay(cal.work[0], [refs.accounts[0]]);
    const { program } = await sending.send(ctxOf(USERS.employee), { month: cal.month });

    // Act
    const noNote = await reviewService.review(ctxOf(USERS.manager), program.id, { decision: "SEND_BACK" }).catch((e) => e);
    const comment = await comments.addComment(ctxOf(USERS.manager), program.id, { date: cal.work[0], body: "Add Lake" });
    const back = await reviewService.review(ctxOf(USERS.manager), program.id, { decision: "SEND_BACK", note: "Add Lake" });
    const again = await sending.send(ctxOf(USERS.employee), { month: cal.month });
    const self = await reviewService.review(ctxOf(USERS.employee), program.id, { decision: "APPROVE" }).catch((e) => e);

    // Assert
    expect(noNote.errorCode).toBe("VALIDATION_FAILED");
    expect(comment).toMatchObject({ body: "Add Lake", canDelete: true, by: { id: 20 } });
    expect(back).toMatchObject({ status: "SENT_BACK", reviewNote: "Add Lake" });
    expect(back.days.find((d) => d.date === cal.work[0]).comments).toHaveLength(1);
    expect(again.program.status).toBe("SUBMITTED");
    expect(self.errorCode).toBe("FORBIDDEN");
  });

  it("takes a plan back before a reviewer opens it, not after", async () => {
    // Arrange
    await planDay(cal.work[0], [refs.accounts[0]]);
    await sending.send(ctxOf(USERS.employee), { month: cal.month });

    // Act
    const back = await sending.withdraw(ctxOf(USERS.employee), { month: cal.month });
    await sending.send(ctxOf(USERS.employee), { month: cal.month });
    await reviewService.getById(USERS.manager, back.program.id);
    const late = await sending.withdraw(ctxOf(USERS.employee), { month: cal.month }).catch((e) => e);
    const empty = await sending.send(ctxOf(USERS.manager), { month: cal.month }).catch((e) => e);

    // Assert
    expect(back.program.status).toBe("DRAFT");
    expect(late.errorCode).toBe("TOUR_PROGRAM_LOCKED");
    expect(empty.errorCode).toBe("TOUR_PROGRAM_EMPTY");
  });

  it("goes straight to APPROVED when approval is not required", async () => {
    // Arrange
    await setRules({ approvalRequired: false });
    await planDay(cal.work[0], [refs.accounts[0]]);

    // Act
    const sent = await sending.send(ctxOf(USERS.employee), { month: cal.month });

    // Assert
    expect(sent.program.status).toBe("APPROVED");
    expect(await linkedActivities()).toHaveLength(1);
  });
});

describe("changes after approval", () => {
  it("lets the planner change an approved day directly when changes are free, and the visits follow", async () => {
    // Arrange
    await setRules({ changeMode: "FREELY" });
    await planDay(cal.work[0], [refs.accounts[0], refs.accounts[1]]);
    await sendAndApprove();

    // Act
    const changed = await planDay(cal.work[0], [refs.accounts[1], refs.accounts[2]], [refs.hill, refs.lake]);

    // Assert
    expect(changed.program).toMatchObject({ status: "APPROVED", canEditApprovedFreely: true });
    expect(await linkedActivities()).toEqual([
      { account_id: refs.accounts[0], status: "Cancelled", date: cal.work[0] },
      { account_id: refs.accounts[1], status: "Pending", date: cal.work[0] },
      { account_id: refs.accounts[2], status: "Pending", date: cal.work[0] },
    ]);
  });

  it("refuses any change when changes are off, and direct edits when they need approval", async () => {
    // Arrange
    await planDay(cal.work[0], [refs.accounts[0]]);
    await sendAndApprove();

    // Act
    const withApproval = await planDay(cal.work[1], [refs.accounts[0]]).catch((e) => e);
    await setRules({ changeMode: "NEVER" });
    const never = await planDay(cal.work[1], [refs.accounts[0]]).catch((e) => e);
    const request = await changes.create(ctxOf(USERS.employee), {
      month: cal.month, date: cal.work[1], dayTypeId: await fieldTypeId(), reasonCode: "MEETING",
    }).catch((e) => e);

    // Assert
    expect(withApproval.errorCode).toBe("TOUR_PROGRAM_LOCKED");
    expect(never.errorCode).toBe("TOUR_PROGRAM_LOCKED");
    expect(request.errorCode).toBe("TOUR_PROGRAM_LOCKED");
  });

  it("applies an approved change request, moving removed clients to another day", async () => {
    // Arrange
    const [d1, d2] = cal.work;
    await planDay(d1, [refs.accounts[0], refs.accounts[1]]);
    await planDay(d2, [refs.accounts[2]], [refs.lake]);
    await sendAndApprove();
    const typeId = await fieldTypeId();

    // Act
    const request = await changes.create(ctxOf(USERS.employee), {
      month: cal.month, date: d1, dayTypeId: typeId, areaIds: [refs.hill], accountIds: [refs.accounts[1]], reasonCode: "ROUTE_CHANGE", moveRemovedTo: d2,
    });
    const twice = await changes.create(ctxOf(USERS.employee), {
      month: cal.month, date: d1, dayTypeId: typeId, reasonCode: "OTHER", note: "Again",
    }).catch((e) => e);
    const listed = await decisions.list(USERS.manager, { month: cal.month });
    const decided = await decisions.decide(ctxOf(USERS.manager), request.id, { decision: "APPROVE" });

    // Assert
    expect(request).toMatchObject({
      status: "PENDING", removed: [{ id: refs.accounts[0] }], added: [], canCancel: true,
    });
    expect(twice.errorCode).toBe("TOUR_CHANGE_PENDING");
    expect(listed.items.map((i) => i.id)).toEqual([request.id]);
    expect(listed.items[0].canDecide).toBe(true);
    expect(decided).toMatchObject({ status: "APPROVED", decidedBy: { id: 20 } });
    expect(await linkedActivities()).toEqual([
      { account_id: refs.accounts[0], status: "Cancelled", date: d1 },
      { account_id: refs.accounts[1], status: "Pending", date: d1 },
      { account_id: refs.accounts[0], status: "Pending", date: d2 },
      { account_id: refs.accounts[2], status: "Pending", date: d2 },
    ]);
  });
});

describe("who sees which plans", () => {
  it("shows a manager their team only, an admin the company, and needs a company for the Super Admin", async () => {
    // Arrange
    await planDay(cal.work[0], [refs.accounts[0]]);
    const next = jest.fn();
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

    // Act
    const managerList = await listService.list(USERS.manager, { month: cal.month });
    const adminList = await listService.list(USERS.admin, { month: cal.month });
    requirePermission("TOUR_PROGRAMS", "APPROVE")({ user: USERS.employee }, res, next);
    const noCompany = await listService.list(USERS.superAdmin, { month: cal.month }).catch((e) => e);
    const superList = await listService.list(USERS.superAdmin, { month: cal.month, companyId: COMPANY });
    const hidden = await reviewService.getById(USERS.employee, managerList.items[0].id + 999).catch((e) => e);

    // Assert
    expect(managerList.items.map((i) => i.user.id)).toEqual([30]);
    expect(managerList.items[0]).toMatchObject({ status: "DRAFT", plannedDays: 1, canRemind: true });
    expect(managerList.own).toMatchObject({ status: "NOT_STARTED", plannedDays: 0 });
    expect(adminList.items.map((i) => i.user.id).sort()).toEqual([20, 30]);
    expect(adminList.counts).toMatchObject({ ALL: 2, DRAFT: 1, NOT_STARTED: 1 });
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
    expect(noCompany.errorCode).toBe("COMPANY_REQUIRED");
    expect(superList.teamSize).toBe(2);
    expect(hidden.errorCode).toBe("NOT_FOUND");
  });
});

describe("filling the month", () => {
  it("copies last month and auto-fills only empty future working days", async () => {
    // Arrange
    const typeId = await fieldTypeId();
    const lastMonth = monthOf(cal.today);
    const lastDates = monthDates(lastMonth, { today: "0000-00-00", weekOff: [0] }).filter((d) => !d.weekOff).map((d) => d.date);
    const tp = await db.query("INSERT INTO tour_programs (company_id, user_id, plan_month, status) VALUES (2, 30, @pm::date, 'APPROVED') RETURNING id", { pm: firstOf(lastMonth) });
    const day = await db.query("INSERT INTO tour_program_days (company_id, tour_program_id, work_date, day_type_id) SELECT 2, @tp, x::date, @typeId FROM unnest(@dates::text[]) AS x RETURNING id", {
      tp: tp.rows[0].id, dates: lastDates, typeId,
    });
    await db.query("INSERT INTO tour_program_day_clients (company_id, tour_program_day_id, account_id) SELECT 2, x, @acc FROM unnest(@ids::int[]) AS x", { ids: day.rows.map((r) => r.id), acc: refs.accounts[3] });
    await planDay(cal.work[0], [refs.accounts[0]]);

    // Act
    const copied = await fill.copyLast(ctxOf(USERS.employee), { month: cal.month });
    await db.query("UPDATE tour_program_days SET is_deleted = true WHERE tour_program_id <> @tp AND work_date <> @d::date", { tp: tp.rows[0].id, d: cal.work[0] });
    const filled = await fill.autoFillMonth(ctxOf(USERS.employee), { month: cal.month });

    // Assert
    const copiedDays = copied.program.days.filter((d) => d.planned);
    expect(copied.filled).toBeGreaterThan(15);
    expect(copiedDays.every((d) => !d.weekOff)).toBe(true);
    expect(copied.program.days.find((d) => d.date === cal.work[0]).clients.map((c) => c.id)).toEqual([refs.accounts[0]]);
    expect(filled.filled).toBeGreaterThan(0);
    expect(filled.program.days.filter((d) => d.weekOff).every((d) => !d.planned)).toBe(true);
    expect(filled.program.coverage.counted).toBe(8);
    expect(filled.program.days.find((d) => d.date === cal.work[0]).clients.map((c) => c.id)).toEqual([refs.accounts[0]]);
  });

  it("refuses a week-off date, a past day and a closed month", async () => {
    // Act
    const weekOff = await planDay(cal.sunday, [refs.accounts[0]]).catch((e) => e);
    const pastMonth = await fill.copyLast(ctxOf(USERS.employee), { month: addMonths(monthOf(cal.today), -1) }).catch((e) => e);
    const pastDay = await planDay(`${addMonths(monthOf(cal.today), -1)}-01`, [refs.accounts[0]]).catch((e) => e);
    const notOwn = await planDay(cal.work[0], [999999]).catch((e) => e);

    // Assert
    expect(weekOff.errorCode).toBe("VALIDATION_FAILED");
    expect(pastMonth.errorCode).toBe("TOUR_MONTH_CLOSED");
    expect(pastDay.errorCode).toBe("TOUR_MONTH_CLOSED");
    expect(notOwn.errorCode).toBe("CROSS_COMPANY_REFERENCE");
  });
});

describe("rules", () => {
  it("saves rules with checks and reads defaults when none are saved", async () => {
    // Arrange
    const defaults = await tourRules(COMPANY);

    // Act
    const saved = await rulesService.saveSettings(RULES_CTX, {
      ...DEFAULT_TOUR_RULES, topCategoryIds: [refs.categoryId], activityTypeId: refs.typeId, farAreaKm: 9.5,
    });
    const foreign = await rulesService.saveSettings(RULES_CTX, { ...DEFAULT_TOUR_RULES, topCategoryIds: [999999] }).catch((e) => e);

    // Assert
    expect(defaults).toEqual({ ...DEFAULT_TOUR_RULES, topCategoryIds: [] });
    expect(saved.rules).toMatchObject({ topCategoryIds: [refs.categoryId], activityTypeId: refs.typeId, farAreaKm: 9.5 });
    expect(saved.categories).toEqual([{ id: refs.categoryId, name: "A", clientType: { code: "SHOP", singular: "Shop", plural: "Shops" } }]);
    expect(foreign.errorCode).toBe("VALIDATION_FAILED");
  });
});
