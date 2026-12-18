/* eslint-disable @stylistic/max-len -- readable one-line expectations */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const { rows, affected } = require("../../test/helpers/mockDb");
const rulesRepo = require("./tourRules.repository");
const programRepo = require("./tourProgram.repository");
const dataRepo = require("./tourPlanData.repository");
const extrasRepo = require("./tourProgramExtras.repository");
const writeRepo = require("./tourProgramWrite.repository");
const activitiesRepo = require("./tourActivities.repository");
const changeRepo = require("./tourChangeRequest.repository");
const { DEFAULT_TOUR_RULES } = require("../constants/tourRules");

beforeEach(() => db.reset());

describe("tourRules.repository", () => {
  it("reads, saves and lists what the rules point at", async () => {
    // Arrange
    db.reset([rows({ send_by_day: 20 }), rows(), affected(1), rows({ id: 5 }), rows({ id: 1, name: "Visit" })]);

    // Act
    const found = await rulesRepo.findRules(2);
    const missing = await rulesRepo.findRules(3);
    await rulesRepo.saveRules(db, 2, { ...DEFAULT_TOUR_RULES, topCategoryIds: [5] }, 10);
    const categories = await rulesRepo.listCategories(2);
    const types = await rulesRepo.listActivityTypes(2);

    // Assert
    expect(found).toEqual({ send_by_day: 20 });
    expect(missing).toBeNull();
    expect(db.statements()[2].text).toMatch(/ON CONFLICT \(company_id\) DO UPDATE/);
    expect(db.statements()[2].params).toMatchObject({ topCategoryIds: [5], activityTypeId: null, userId: 10 });
    expect(categories).toEqual([{ id: 5 }]);
    expect(types).toEqual([{ id: 1, name: "Visit" }]);
  });
});

describe("tourProgram.repository", () => {
  it("reads programs, days, stats and locks", async () => {
    // Arrange
    db.reset([rows({ id: 1 }), rows({ id: 1 }), rows({ id: 1, status: "DRAFT" }), rows({ id: 7 }), rows({ id: 8 }), rows({ user_id: 30, visits: 3 }), rows({ id: 8 }, { id: 9 })]);

    // Act
    const one = await programRepo.findById(2, 1);
    const month = await programRepo.findForMonth(2, "2027-01-01", [30]);
    const locked = await programRepo.lockById(db, 2, 1);
    const days = await programRepo.findDays(2, [1]);
    const day = await programRepo.lockDay(db, 2, 1, "2027-01-04");
    const stats = await programRepo.monthStats(2, "2026-12-01", [30]);
    const ids = await programRepo.dayIdsOf(db, 2, 1);

    // Assert
    expect(one).toEqual({ id: 1 });
    expect(month).toHaveLength(1);
    expect(locked.status).toBe("DRAFT");
    expect(days).toEqual([{ id: 7 }]);
    expect(day).toEqual({ id: 8 });
    expect(stats[0].visits).toBe(3);
    expect(ids).toEqual([8, 9]);
    expect(db.statements()[2].text).toMatch(/FOR UPDATE/);
  });

  it("skips queries for empty lists and returns null when missing", async () => {
    // Act / Assert
    expect(await programRepo.findForMonth(2, "2027-01-01", [])).toEqual([]);
    expect(await programRepo.findDays(2, [])).toEqual([]);
    expect(await programRepo.monthStats(2, "2027-01-01", [])).toEqual([]);
    expect(await programRepo.findById(2, 1)).toBeNull();
    expect(await programRepo.lockById(db, 2, 1)).toBeNull();
    expect(await programRepo.lockDay(db, 2, 1, "2027-01-04")).toBeNull();
    expect(db.statements()).toHaveLength(3);
  });
});

describe("tourPlanData.repository", () => {
  it("reads clients, areas and people in each scope", async () => {
    // Arrange
    db.reset([rows({ id: 1 }), rows({ id: 7 }), rows({ id: 7 }), rows({ id: 30 }), rows({ id: 30 }), rows({ id: 30 }), rows({ person: { id: 20 } }), rows({ id: 1 })]);

    // Act
    const clients = await dataRepo.clientsFor(2, [30], [1]);
    const centres = await dataRepo.areaCentres(2, [7]);
    const valid = await dataRepo.validAreaIds(2, [7]);
    await dataRepo.people(2, { userIds: [30] });
    await dataRepo.people(2, { teamManagerId: 20 });
    await dataRepo.people(2, { exceptUserId: 10 });
    const chain = await dataRepo.managerChain(2, 30, 10);
    const accounts = await dataRepo.accountsByIds(2, [1]);

    // Assert
    expect(clients).toEqual([{ id: 1 }]);
    expect(centres).toEqual([{ id: 7 }]);
    expect(valid).toEqual([7]);
    expect(db.statements()[4].text).toMatch(/user_team/);
    expect(db.statements()[5].params).toMatchObject({ exceptUserId: 10 });
    expect(chain).toEqual([{ id: 20 }]);
    expect(accounts).toEqual([{ id: 1 }]);
  });

  it("skips queries for empty lists", async () => {
    // Act / Assert
    expect(await dataRepo.clientsFor(2, [])).toEqual([]);
    expect(await dataRepo.areaCentres(2, [])).toEqual([]);
    expect(await dataRepo.validAreaIds(2, [])).toEqual([]);
    expect(await dataRepo.accountsByIds(2, [])).toEqual([]);
    await dataRepo.people(2, {});
    expect(db.statements()[0].params).toMatchObject({ exceptUserId: 0 });
  });
});

describe("tourProgramExtras.repository", () => {
  it("reads and writes comments, events, waiting changes and joint working", async () => {
    // Arrange
    db.reset([rows({ id: 3 }), rows({ id: 3 }), rows({ id: 4 }), affected(1), rows(), rows({ event: "SENT" }), rows({ user_id: 30 }), rows({ id: 8 }), rows({ work_date: "2027-01-04" })]);

    // Act
    const list = await extrasRepo.commentsFor(2, [1]);
    const comment = await extrasRepo.findComment(2, 3);
    const id = await extrasRepo.insertComment(db, {
      companyId: 2, programId: 1, date: "2027-01-04", body: "Ok", userId: 20,
    });
    const deleted = await extrasRepo.deleteComment(2, 3, 20);
    await extrasRepo.insertEvent(db, {
      companyId: 2, userId: 30, planMonth: "2027-01-01", event: "SENT", note: "x".repeat(600),
    });
    const events = await extrasRepo.eventsFor(2, 30, "2027-01-01");
    const reminded = await extrasRepo.remindedToday(2, [30], "2027-01-01");
    const pending = await extrasRepo.pendingChangesFor(2, [1]);
    const joint = await extrasRepo.teamJointFor(2, "2027-01-01", 20);

    // Assert
    expect(list).toEqual([{ id: 3 }]);
    expect(comment).toEqual({ id: 3 });
    expect(id).toBe(4);
    expect(deleted).toBe(true);
    expect(db.statements()[4].params).toMatchObject({ programId: null, date: null, by: null });
    expect(db.statements()[4].params.note).toHaveLength(500);
    expect(events[0].event).toBe("SENT");
    expect(reminded).toEqual([30]);
    expect(pending).toEqual([{ id: 8 }]);
    expect(joint).toHaveLength(1);
  });

  it("skips queries for empty lists and reports missing rows", async () => {
    // Act / Assert
    expect(await extrasRepo.commentsFor(2, [])).toEqual([]);
    expect(await extrasRepo.remindedToday(2, [], "2027-01-01")).toEqual([]);
    expect(await extrasRepo.pendingChangesFor(2, [])).toEqual([]);
    expect(await extrasRepo.findComment(2, 3)).toBeNull();
    expect(await extrasRepo.deleteComment(2, 3, 20)).toBe(false);
  });
});

describe("tourProgramWrite.repository", () => {
  it("opens a program, changes it and writes days with their links", async () => {
    // Arrange
    db.reset([affected(1), rows({ id: 1, status: "DRAFT" }), affected(1), affected(1), rows({ id: 8 })]);

    // Act
    const opened = await writeRepo.ensureProgram(db, {
      companyId: 2, userId: 30, planMonth: "2027-01-01", actorId: 30,
    });
    await writeRepo.updateProgram(db, 2, 1, {
      status: "SUBMITTED", submittedAt: "NOW", reviewNote: null, bogus: 1,
    }, 30);
    await writeRepo.markOpened(db, 2, 1);
    const dayId = await writeRepo.insertDay(db, {
      companyId: 2, programId: 1, date: "2027-01-04", dayTypeId: 1, jointUserId: null, note: null, actorId: 30,
    });
    await writeRepo.updateDay(db, {
      companyId: 2, dayId: 8, dayTypeId: 1, jointUserId: 20, note: "x", actorId: 30,
    });
    await writeRepo.replaceDayLinks(db, {
      companyId: 2, dayId: 8, areaIds: [7], accountIds: [1, 2], actorId: 30,
    });
    await writeRepo.replaceDayLinks(db, {
      companyId: 2, dayId: 8, areaIds: [], accountIds: [], actorId: 30,
    });
    await writeRepo.deleteDay(db, { companyId: 2, dayId: 8, actorId: 30 });

    // Assert
    expect(opened).toEqual({ row: { id: 1, status: "DRAFT" }, created: true });
    const texts = db.statements().map((s) => s.text);
    expect(texts[2]).toMatch(/status = @status, submitted_at = now\(\), review_note = @reviewNote/);
    expect(texts[2]).not.toMatch(/bogus/);
    expect(dayId).toBe(8);
    expect(texts.filter((t) => /INSERT INTO tour_program_day_(areas|clients)/.test(t))).toHaveLength(2);
    expect(texts.at(-1)).toMatch(/UPDATE tour_program_days SET is_deleted = true/);
  });
});

describe("tourActivities.repository", () => {
  it("adds, cancels removed and cancels unlinked planned visits", async () => {
    // Arrange
    db.reset([rows({ id: 50 }), rows({ id: 51 }), rows({ id: 52 })]);
    const base = {
      companyId: 2, today: "2027-01-01", timeZone: "Asia/Kolkata", actorId: 20,
    };

    // Act
    const created = await activitiesRepo.insertForDays(db, { ...base, dayIds: [8], activityTypeId: 1 });
    const removed = await activitiesRepo.cancelRemoved(db, { companyId: 2, dayIds: [8], actorId: 20 });
    const unlinked = await activitiesRepo.cancelUnlinked(db, { ...base, userId: 30, planMonth: "2027-01-01" });
    const none = await activitiesRepo.insertForDays(db, { ...base, dayIds: [], activityTypeId: 1 });
    const noneRemoved = await activitiesRepo.cancelRemoved(db, { companyId: 2, dayIds: [], actorId: 20 });

    // Assert
    expect([created, removed, unlinked, none, noneRemoved]).toEqual([[50], [51], [52], [], []]);
    expect(db.statements()[0].text).toMatch(/time '18:00'/);
    expect(db.statements()[2].text).toMatch(/tour_program_day_id IS NULL/);
  });
});

describe("tourChangeRequest.repository", () => {
  it("finds, lists, inserts, locks and decides requests", async () => {
    // Arrange
    db.reset([rows({ id: 4 }), rows({ id: 4 }), rows({ id: 4 }), rows({ id: 5 }), rows({ id: 4, status: "PENDING" }), affected(1)]);

    // Act
    const found = await changeRepo.findById(2, 4);
    await changeRepo.list(2, { programId: 1 });
    await changeRepo.list(2, { userIds: [30], planMonth: "2027-01-01", status: "PENDING" });
    const id = await changeRepo.insert(db, {
      companyId: 2, programId: 1, date: "2027-01-04", reasonCode: "OTHER", dayTypeId: 1, areaIds: [], accountIds: [1], before: { name: "Field" }, userId: 30,
    });
    const locked = await changeRepo.lock(db, 2, 4);
    await changeRepo.decide(db, {
      companyId: 2, id: 4, status: "APPROVED", userId: 20, byReviewer: true,
    });

    // Assert
    expect(found).toEqual({ id: 4 });
    expect(db.statements()[1].text).toMatch(/cr.tour_program_id = @programId/);
    expect(db.statements()[2].text).toMatch(/tp.plan_month = @planMonth::date AND cr.status = @status/);
    expect(id).toBe(5);
    expect(db.statements()[3].params).toMatchObject({ before: "{\"name\":\"Field\"}", note: null, moveRemovedTo: null });
    expect(locked.status).toBe("PENDING");
    expect(db.statements()[5].params).toMatchObject({ note: null, byReviewer: true });
    expect(await changeRepo.findById(2, 9)).toBeNull();
    expect(await changeRepo.lock(db, 2, 9)).toBeNull();
  });
});
