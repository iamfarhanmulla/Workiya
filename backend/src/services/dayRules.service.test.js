/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/dayRules.repository");
jest.mock("../repositories/dayTypes.repository");
jest.mock("./audit.service", () => ({ log: jest.fn().mockResolvedValue(undefined) }));

const db = require("../config/db");
const dayRulesRepository = require("../repositories/dayRules.repository");
const dayTypesRepository = require("../repositories/dayTypes.repository");
const audit = require("./audit.service");
const service = require("./dayRules.service");
const { DEFAULT_RULES } = require("../constants/dayRules");

const CTX = {
  companyId: 2, userId: 10, ip: "10.0.0.1", userAgent: "jest",
};
const RULE_ROW = {
  week_off: [0, 6],
  late_after: "09:45",
  full_day_minutes: 480,
  half_day_minutes: 240,
  auto_close_at: "23:00",
  send_within_days: 3,
  edit_after_send: false,
  finish_yesterday_first: true,
  location_required: true,
  far_visit_meters: 300,
  km_auto: false,
  reviewer: "DIRECT_MANAGER",
};
const TYPE_ROWS = [
  {
    id: 1, code: "FIELD", name: "Field work", icon: "route", counts_as: "PRESENT", visits_expected: true, location_needed: true, shown_to_reps: true, sort_order: 1, is_active: true,
  },
  {
    id: 9, code: null, name: "Stock day", icon: null, counts_as: "PRESENT", visits_expected: false, location_needed: false, shown_to_reps: false, sort_order: 7, is_active: true,
  },
  {
    id: 10, code: null, name: "Old", icon: null, counts_as: "PRESENT", visits_expected: false, location_needed: false, shown_to_reps: true, sort_order: 8, is_active: false,
  },
];
const MODE_ROWS = [
  {
    id: 3, name: "Bike", sort_order: 1, is_active: true,
  },
  {
    id: 4, name: "Car", sort_order: 2, is_active: false,
  },
];

beforeEach(() => {
  db.reset();
  dayRulesRepository.findRules.mockResolvedValue(null);
  dayRulesRepository.listDayTypes.mockResolvedValue(TYPE_ROWS);
  dayRulesRepository.listTravelModes.mockResolvedValue(MODE_ROWS);
});

describe("dayRules.service reads", () => {
  it("uses the defaults without a rules row and the stored rules otherwise", async () => {
    // Act
    const defaults = await service.getRules(2);
    dayRulesRepository.findRules.mockResolvedValue(RULE_ROW);
    const stored = await service.getRules(2);

    // Assert
    expect(defaults).toEqual(DEFAULT_RULES);
    expect(defaults.weekOff).not.toBe(DEFAULT_RULES.weekOff);
    expect(stored).toEqual({
      weekOff: [0, 6],
      lateAfter: "09:45",
      fullDayMinutes: 480,
      halfDayMinutes: 240,
      autoCloseAt: "23:00",
      sendWithinDays: 3,
      editAfterSend: false,
      finishYesterdayFirst: true,
      locationRequired: true,
      farVisitMeters: 300,
      kmAuto: false,
      reviewer: "DIRECT_MANAGER",
    });
    expect(service.toRules({ ...RULE_ROW, week_off: null }).weekOff).toEqual([]);
  });

  it("adds the built-ins when needed and lists active day types and travel modes", async () => {
    // Act
    const settings = await service.getSettings(2);

    // Assert
    expect(dayRulesRepository.ensureDefaults).toHaveBeenCalledWith(2);
    expect(settings.dayTypes).toEqual([
      {
        id: 1, code: "FIELD", name: "Field work", icon: "route", countsAs: "PRESENT", visitsExpected: true, locationNeeded: true, shownToReps: true, sortOrder: 1,
      },
      {
        id: 9, code: null, name: "Stock day", icon: null, countsAs: "PRESENT", visitsExpected: false, locationNeeded: false, shownToReps: false, sortOrder: 7,
      },
    ]);
    expect(settings.travelModes).toEqual([{ id: 3, name: "Bike", sortOrder: 1 }]);
    expect(settings.rules).toEqual(DEFAULT_RULES);
  });
});

describe("dayRules.service saveSettings", () => {
  const BODY = {
    rules: { ...DEFAULT_RULES, weekOff: [0] },
    dayTypes: [
      {
        id: 1, name: "Field", icon: "route", countsAs: "PRESENT", visitsExpected: true, locationNeeded: true, shownToReps: true, sortOrder: 1,
      },
      {
        name: "Training camp", icon: "school", countsAs: "PRESENT", visitsExpected: false, locationNeeded: true, shownToReps: true, sortOrder: 2,
      },
    ],
    travelModes: [{ id: 3, name: "Motorbike", sortOrder: 1 }, { name: "Walk", sortOrder: 2 }],
  };

  it("saves everything in one transaction and audits before and after", async () => {
    // Act
    await service.saveSettings(CTX, BODY);

    // Assert
    expect(db.transactionLog()).toEqual(["BEGIN", "COMMIT"]);
    expect(dayRulesRepository.saveRules).toHaveBeenCalledWith(expect.anything(), 2, BODY.rules, 10);
    expect(dayTypesRepository.deleteOtherDayTypes).toHaveBeenCalledWith(expect.anything(), 2, [1], 10);
    expect(dayTypesRepository.updateDayType).toHaveBeenCalledWith(expect.anything(), 2, BODY.dayTypes[0], 10);
    expect(dayTypesRepository.insertDayType).toHaveBeenCalledWith(expect.anything(), 2, BODY.dayTypes[1], 10);
    expect(dayTypesRepository.deleteOtherTravelModes).toHaveBeenCalledWith(expect.anything(), 2, [3], 10);
    expect(dayTypesRepository.updateTravelMode).toHaveBeenCalledTimes(1);
    expect(dayTypesRepository.insertTravelMode).toHaveBeenCalledTimes(1);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "DAY_RULES_UPDATED", entityType: "AttendanceRules", entityId: 2, companyId: 2, performedBy: 10,
    }));
  });

  it.each([
    ["an unknown day type id", { ...BODY, dayTypes: [{ ...BODY.dayTypes[0], id: 77 }] }, "Unknown day type id 77."],
    ["an unknown travel mode id", { ...BODY, travelModes: [{ id: 4, name: "Car", sortOrder: 1 }] }, "Unknown travel mode id 4."],
    ["two day types with one name", { ...BODY, dayTypes: [BODY.dayTypes[1], { ...BODY.dayTypes[1], name: " training CAMP" }] }, "Two day types are called \" training CAMP\"."],
    ["two travel modes with one name", { ...BODY, travelModes: [{ name: "Car", sortOrder: 1 }, { name: "car", sortOrder: 2 }] }, "Two travel modes are called \"car\"."],
  ])("refuses %s", async (_name, body, message) => {
    // Act
    const run = service.saveSettings(CTX, body);

    // Assert
    await expect(run).rejects.toThrow(message);
    expect(db.withTransaction).not.toHaveBeenCalled();
  });

  it("turns a name clash in the database into 409 and rethrows other errors", async () => {
    // Arrange
    dayRulesRepository.saveRules
      .mockRejectedValueOnce(Object.assign(new Error("dup"), { code: "23505" }))
      .mockRejectedValueOnce(new Error("boom"));

    // Act
    const clash = service.saveSettings(CTX, BODY);
    await expect(clash).rejects.toMatchObject({ status: 409, errorCode: "CONFLICT" });
    const other = service.saveSettings(CTX, BODY);

    // Assert
    await expect(other).rejects.toThrow("boom");
    expect(audit.log).not.toHaveBeenCalled();
  });
});
