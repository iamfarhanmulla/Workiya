jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const { rows } = require("../../test/helpers/mockDb");
const repository = require("./workDayLinks.repository");

beforeEach(() => db.reset());

describe("workDayLinks.repository people and areas", () => {
  it("lists active managers and employees of the company except one person", async () => {
    // Arrange
    db.reset([rows({ person: { id: 20, name: "Max" } })]);

    // Act
    const people = await repository.listCompanions(2, 30);

    // Assert
    expect(people).toEqual([{ id: 20, name: "Max" }]);
    const [call] = db.statements();
    expect(call.text).toMatch(/code IN \('MANAGER', 'EMPLOYEE'\)/);
    expect(call.text).toMatch(/u\.id <> @exceptUserId/);
    expect(call.params).toEqual({ companyId: 2, exceptUserId: 30 });
  });

  it("finds a person's direct manager", async () => {
    // Arrange
    db.reset([rows({ person: { id: 20 } }), rows()]);

    // Act / Assert
    expect(await repository.managerOf(30)).toEqual({ id: 20 });
    expect(await repository.managerOf(99)).toBeNull();
    expect(db.statements()[0].text).toMatch(/u\.manager_id/);
  });

  it("keeps only valid companion and area ids, without a query for none", async () => {
    // Arrange
    db.reset([rows({ id: 20 }), rows({ id: 4 })]);

    // Act
    const people = await repository.validCompanionIds(2, [20, 40], 30);
    const areas = await repository.validAreaIds(2, [4, 9]);
    const none = await repository.validCompanionIds(2, [], 30);
    const noAreas = await repository.validAreaIds(2, []);

    // Assert
    expect(people).toEqual([20]);
    expect(areas).toEqual([4]);
    expect(none).toEqual([]);
    expect(noAreas).toEqual([]);
    expect(db.statements()).toHaveLength(2);
    expect(db.statements()[1].params).toEqual({ companyId: 2, ids: [4, 9] });
  });
});

describe("workDayLinks.repository replace", () => {
  it("soft-deletes the old areas, then inserts the new ones", async () => {
    // Act
    await repository.replaceLinks(db, "areas", {
      companyId: 2, dayId: 5, ids: [4, 6], userId: 30,
    });

    // Assert
    const [remove, insert] = db.statements();
    expect(remove.text).toMatch(/UPDATE work_day_areas SET is_deleted = true/);
    expect(insert.text).toMatch(/INSERT INTO work_day_areas \(company_id, work_day_id, area_id/);
    expect(insert.params).toEqual({
      companyId: 2, dayId: 5, ids: [4, 6], userId: 30,
    });
  });

  it("only clears companions when none are left", async () => {
    // Act
    await repository.replaceLinks(db, "companions", {
      companyId: 2, dayId: 5, ids: [], userId: 30,
    });

    // Assert
    expect(db.statements()).toHaveLength(1);
    expect(db.statements()[0].text).toMatch(/UPDATE work_day_companions/);
  });

  it("replaces the reasons for planned visits not done", async () => {
    // Act
    await repository.replaceMissedReasons(db, {
      companyId: 2, dayId: 5, userId: 30, reasons: [{ activityId: 11, reason: "Closed" }],
    });
    await repository.replaceMissedReasons(db, {
      companyId: 2, dayId: 5, userId: 30, reasons: [],
    });

    // Assert
    const statements = db.statements();
    expect(statements).toHaveLength(3);
    expect(statements[1].params.rows).toBe(JSON.stringify([{ activity_id: 11, reason: "Closed" }]));
  });

  it("stores visit companions, skipping an empty list", async () => {
    // Act
    await repository.insertSubmissionCompanions(db, {
      companyId: 2, submissionId: 40, ids: [], userId: 30,
    });
    await repository.insertSubmissionCompanions(db, {
      companyId: 2, submissionId: 40, ids: [20], userId: 30,
    });

    // Assert
    expect(db.statements()).toHaveLength(1);
    expect(db.statements()[0].text).toMatch(/INSERT INTO submission_companions/);
    expect(db.statements()[0].params).toEqual({
      companyId: 2, submissionId: 40, ids: [20], userId: 30,
    });
  });
});
