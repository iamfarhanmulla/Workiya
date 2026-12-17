/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const { rows, affected } = require("../../test/helpers/mockDb");
const repository = require("./dayRules.repository");
const typesRepository = require("./dayTypes.repository");
const { DEFAULT_RULES } = require("../constants/dayRules");

const TYPE = {
  id: 9, name: "Stock day", icon: null, countsAs: "PRESENT", visitsExpected: true, locationNeeded: true, shownToReps: false, sortOrder: 7,
};

beforeEach(() => db.reset());

describe("dayRules.repository", () => {
  it("reads the company's rules or null", async () => {
    // Arrange
    db.reset([rows({ late_after: "10:30" })]);

    // Act
    const found = await repository.findRules(2);
    const missing = await repository.findRules(3);

    // Assert
    expect(found).toEqual({ late_after: "10:30" });
    expect(missing).toBeNull();
    expect(db.statements()[0].text).toMatch(/to_char\(late_after, 'HH24:MI'\)/);
  });

  it("upserts the rules row", async () => {
    // Act
    await repository.saveRules(db, 2, DEFAULT_RULES, 10);

    // Assert
    const [call] = db.statements();
    expect(call.text).toMatch(/ON CONFLICT \(company_id\) DO UPDATE/);
    expect(call.params).toMatchObject({
      companyId: 2, weekOff: [0], lateAfter: "10:30", reviewer: "DIRECT_MANAGER", userId: 10,
    });
  });

  it("adds the built-in day types and travel modes only to a company that never had any", async () => {
    // Act
    await repository.ensureDefaults(2);

    // Assert
    const [types, modes] = db.statements();
    expect(types.text).toMatch(/WHERE NOT EXISTS \(SELECT 1 FROM day_types WHERE company_id = @companyId\)/);
    expect(JSON.parse(types.params.rows).map((t) => t.code)).toEqual(["FIELD", "MEETING", "OFFICE", "TRAINING", "LEAVE", "HOLIDAY"]);
    expect(JSON.parse(modes.params.rows)).toEqual([
      { name: "Bike", sort_order: 1 }, { name: "Car", sort_order: 2 }, { name: "Public transport", sort_order: 3 },
    ]);
  });

  it("lists and finds day types and travel modes", async () => {
    // Arrange
    db.reset([rows({ id: 1 }), rows({ id: 1 }), rows(), rows({ id: 3 })]);

    // Act
    const types = await repository.listDayTypes(2);
    const type = await repository.findDayType(2, 1);
    const none = await repository.findDayType(2, 99);
    const modes = await repository.listTravelModes(2);

    // Assert
    expect(types).toEqual([{ id: 1 }]);
    expect(type).toEqual({ id: 1 });
    expect(none).toBeNull();
    expect(modes).toEqual([{ id: 3 }]);
  });
});

describe("dayTypes.repository", () => {
  it("inserts and updates day types", async () => {
    // Arrange
    db.reset([rows({ id: 9 }), affected(1), affected(0)]);

    // Act
    const id = await typesRepository.insertDayType(db, 2, TYPE, 10);
    const updated = await typesRepository.updateDayType(db, 2, TYPE, 10);
    const missing = await typesRepository.updateDayType(db, 2, { ...TYPE, icon: "route" }, 10);

    // Assert
    expect(id).toBe(9);
    expect(updated).toBe(true);
    expect(missing).toBe(false);
    expect(db.statements()[0].params).toMatchObject({ name: "Stock day", icon: null, shownToReps: false });
    expect(db.statements()[2].params.icon).toBe("route");
  });

  it("soft-deletes only the company's own day types left out", async () => {
    // Act
    await typesRepository.deleteOtherDayTypes(db, 2, [9], 10);

    // Assert
    const [call] = db.statements();
    expect(call.text).toMatch(/code IS NULL/);
    expect(call.text).toMatch(/NOT \(id = ANY\(@keepIds::int\[\]\)\)/);
    expect(call.params).toEqual({ companyId: 2, keepIds: [9], userId: 10 });
  });

  it("inserts, updates and removes travel modes", async () => {
    // Arrange
    db.reset([rows({ id: 3 }), affected(1)]);

    // Act
    const id = await typesRepository.insertTravelMode(db, 2, { name: "Walk", sortOrder: 4 }, 10);
    const updated = await typesRepository.updateTravelMode(db, 2, { id: 3, name: "Bike", sortOrder: 1 }, 10);
    await typesRepository.deleteOtherTravelModes(db, 2, [3], 10);

    // Assert
    expect(id).toBe(3);
    expect(updated).toBe(true);
    expect(db.statements()[2].text).toMatch(/UPDATE travel_modes SET is_deleted = true/);
  });
});
