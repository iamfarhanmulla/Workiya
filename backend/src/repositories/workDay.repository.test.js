/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const { rows, affected } = require("../../test/helpers/mockDb");
const repository = require("./workDay.repository");

const STATS = { farMeters: 500 };

beforeEach(() => db.reset());

describe("workDay.repository reads", () => {
  it("finds a day by id within the company, with the far-visit distance bound", async () => {
    // Arrange
    db.reset([rows({ id: 5 })]);

    // Act
    const row = await repository.findById(2, 5, STATS);

    // Assert
    expect(row).toEqual({ id: 5 });
    const [call] = db.statements();
    expect(call.text).toMatch(/WHERE w\.id = @id AND w\.company_id = @companyId AND NOT w\.is_deleted/);
    expect(call.text).toMatch(/ST_DistanceSphere/);
    expect(call.params).toEqual({ id: 5, companyId: 2, farMeters: 500 });
  });

  it("returns null when nothing matches", async () => {
    // Act / Assert
    expect(await repository.findById(2, 5, STATS)).toBeNull();
    expect(await repository.findByUserDate(2, 30, "2026-12-17", STATS)).toBeNull();
  });

  it("finds a person's day of a date and their unsent earlier days", async () => {
    // Arrange
    db.reset([rows({ id: 5 }), rows({ id: 4 }, { id: 3 })]);

    // Act
    const day = await repository.findByUserDate(2, 30, "2026-12-17", STATS);
    const unsent = await repository.findUnsentBefore(2, 30, "2026-12-17", STATS);

    // Assert
    expect(day).toEqual({ id: 5 });
    expect(unsent).toEqual([{ id: 4 }, { id: 3 }]);
    const [byDate, before] = db.statements();
    expect(byDate.params).toEqual({
      companyId: 2, userId: 30, date: "2026-12-17", farMeters: 500,
    });
    expect(before.text).toMatch(/w\.status IN \('IN_PROGRESS', 'AUTO_CLOSED'\)/);
    expect(before.text).toMatch(/ORDER BY w\.work_date DESC/);
  });

  it("checks the team tree", async () => {
    // Arrange
    db.reset([rows({ found: true }), rows()]);

    // Act / Assert
    expect(await repository.inTeam(2, 20, 30)).toBe(true);
    expect(await repository.inTeam(2, 20, 31)).toBe(false);
    expect(db.statements()[0].text).toMatch(/user_team\(@companyId::int, @managerId::int\)/);
  });
});

describe("workDay.repository writes", () => {
  it("inserts an open day with nulls for what was not given", async () => {
    // Arrange
    db.reset([rows({ id: 9 })]);

    // Act
    const id = await repository.insert(db, {
      companyId: 2, userId: 30, workDate: "2026-12-17", dayTypeId: 1,
    });

    // Assert
    expect(id).toBe(9);
    expect(db.statements()[0].params).toEqual({
      companyId: 2,
      userId: 30,
      workDate: "2026-12-17",
      dayTypeId: 1,
      travelModeId: null,
      status: "IN_PROGRESS",
      latitude: null,
      longitude: null,
      accuracyM: null,
      address: null,
      meetingNote: null,
      leaveReason: null,
      note: null,
      sendNow: false,
    });
  });

  it("inserts a leave day as sent", async () => {
    // Arrange
    db.reset([rows({ id: 9 })]);

    // Act
    await repository.insert(db, {
      companyId: 2, userId: 30, workDate: "2026-12-17", dayTypeId: 5, sendNow: true, leaveReason: "Sick", latitude: 1, longitude: 2, accuracyM: 5, address: "x", travelModeId: 3, meetingNote: "m", note: "n",
    });

    // Assert
    expect(db.statements()[0].params).toMatchObject({
      status: "SUBMITTED", sendNow: true, leaveReason: "Sick", travelModeId: 3,
    });
  });

  it("locks a day row for update", async () => {
    // Arrange
    db.reset([rows({ id: 5, status: "IN_PROGRESS" }), rows()]);

    // Act
    const locked = await repository.lockForUpdate(db, 2, 5);
    const missing = await repository.lockForUpdate(db, 2, 6);

    // Assert
    expect(locked).toEqual({ id: 5, status: "IN_PROGRESS" });
    expect(missing).toBeNull();
    expect(db.statements()[0].text).toMatch(/FOR UPDATE/);
  });

  it("updates only known columns, with now() for NOW", async () => {
    // Arrange
    db.reset([affected(1)]);

    // Act
    const count = await repository.update(db, 2, 5, {
      status: "SUBMITTED", submittedAt: "NOW", kmReported: 4, hacked: "x",
    }, 30);

    // Assert
    expect(count).toBe(1);
    const [call] = db.statements();
    expect(call.text).toMatch(/SET status = @v_status, submitted_at = now\(\), km_reported = @v_kmReported, updated_at = now\(\), updated_by = @userId/);
    expect(call.text).not.toMatch(/hacked/);
    expect(call.params).toEqual({
      companyId: 2, id: 5, userId: 30, v_status: "SUBMITTED", v_kmReported: 4,
    });
  });

  it("does nothing without columns to change", async () => {
    // Act
    const count = await repository.update(db, 2, 5, { nope: 1 }, 30);

    // Assert
    expect(count).toBe(0);
    expect(db.statements()).toHaveLength(0);
  });
});
