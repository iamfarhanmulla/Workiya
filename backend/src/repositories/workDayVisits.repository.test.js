jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const { rows } = require("../../test/helpers/mockDb");
const repository = require("./workDayVisits.repository");

beforeEach(() => db.reset());

describe("workDayVisits.repository", () => {
  it("lists done visits then planned ones not done for one day", async () => {
    // Arrange
    db.reset([rows({ activity_id: 11 })]);

    // Act
    const visits = await repository.visitList(2, 5, 500);

    // Assert
    expect(visits).toEqual([{ activity_id: 11 }]);
    const [call] = db.statements();
    expect(call.text).toMatch(/UNION ALL/);
    expect(call.text).toMatch(/submission_companions/);
    expect(call.text).toMatch(/work_day_missed_visits/);
    expect(call.text).toMatch(/a\.status <> 'Completed'/);
    expect(call.params).toEqual({ companyId: 2, dayId: 5, farMeters: 500 });
  });

  it("lists planned visits not done, by default on the pool", async () => {
    // Arrange
    db.reset([rows({ activity_id: 11, client_name: "Alpha" })]);

    // Act
    const list = await repository.plannedNotDone(2, 5);

    // Assert
    expect(list).toEqual([{ activity_id: 11, client_name: "Alpha" }]);
    expect(db.statements()[0].text).toMatch(/a\.source = 'PLAN'/);
  });

  it("reads check-in points of days, none for no days", async () => {
    // Arrange
    db.reset([rows({ day_id: 5, latitude: 1, longitude: 2 })]);

    // Act
    const none = await repository.checkInPoints(2, []);
    const points = await repository.checkInPoints(2, [5]);

    // Assert
    expect(none).toEqual([]);
    expect(points).toHaveLength(1);
    expect(db.statements()).toHaveLength(1);
    expect(db.statements()[0].params).toEqual({ companyId: 2, dayIds: [5] });
  });

  it("sums today's plan by client type and the points of a date", async () => {
    // Arrange
    db.reset([rows({ code: "SHOP", plural: "Shops", count: 3 }), rows({ latitude: 1 })]);

    // Act
    const plan = await repository.planSummary(2, 30, "2026-12-17");
    const points = await repository.pointsOn(2, 30, "2026-12-17");

    // Assert
    expect(plan).toEqual([{ code: "SHOP", plural: "Shops", count: 3 }]);
    expect(points).toEqual([{ latitude: 1 }]);
    const [planCall, pointCall] = db.statements();
    expect(planCall.params).toEqual({ companyId: 2, userId: 30, date: "2026-12-17" });
    expect(planCall.text).toMatch(/GROUP BY ct\.code/);
    expect(pointCall.text).toMatch(/s\.submitted_by = @userId/);
  });
});
