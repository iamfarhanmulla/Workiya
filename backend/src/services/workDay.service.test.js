/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/workDay.repository");
jest.mock("../repositories/workDayLinks.repository");
jest.mock("../repositories/workDayVisits.repository");
jest.mock("../repositories/dayRules.repository");
jest.mock("./dayRules.service");
jest.mock("./workDayClose.service");
jest.mock("./audit.service", () => ({ log: jest.fn().mockResolvedValue(undefined) }));
jest.mock("./dayContext", () => ({
  ...jest.requireActual("./dayContext"), dayContext: jest.fn(),
}));

const db = require("../config/db");
const workDayRepository = require("../repositories/workDay.repository");
const linksRepository = require("../repositories/workDayLinks.repository");
const visitsRepository = require("../repositories/workDayVisits.repository");
const dayRulesRepository = require("../repositories/dayRules.repository");
const dayRulesService = require("./dayRules.service");
const workDayClose = require("./workDayClose.service");
const audit = require("./audit.service");
const { dayContext } = require("./dayContext");
const service = require("./workDay.service");
const { USERS } = require("../../test/helpers/apiHarness");
const { dayRow, dayCtx, MANAGER } = require("../../test/helpers/workDayFixtures");

const CONTEXT = { user: USERS.employee, ip: "10.0.0.1", userAgent: "jest" };
const FIELD = {
  id: 1, code: "FIELD", counts_as: "PRESENT", location_needed: true, is_active: true,
};
const LEAVE = {
  id: 5, code: "LEAVE", counts_as: "LEAVE", location_needed: false, is_active: true,
};
const HOME = { latitude: 19.07, longitude: 72.87 };

beforeEach(() => {
  db.reset();
  dayContext.mockResolvedValue(dayCtx());
  workDayClose.closeStaleForUser.mockResolvedValue({ closed: 0, companies: 0 });
  workDayRepository.findByUserDate.mockResolvedValue(null);
  workDayRepository.findUnsentBefore.mockResolvedValue([]);
  workDayRepository.insert.mockResolvedValue(5);
  workDayRepository.findById.mockResolvedValue(dayRow());
  dayRulesRepository.findDayType.mockResolvedValue(FIELD);
  dayRulesRepository.listTravelModes.mockResolvedValue([{ id: 2, is_active: true }]);
  linksRepository.validCompanionIds.mockImplementation(async (_c, ids) => ids);
  linksRepository.managerOf.mockResolvedValue(null);
});

describe("workDay.service getToday", () => {
  it("closes stale days, then returns today's day, pending days, plan and km so far", async () => {
    // Arrange
    dayRulesService.catalog.mockResolvedValue({
      dayTypes: [{ id: 1, shownToReps: true }, { id: 9, shownToReps: false }],
      travelModes: [{ id: 2, name: "Bike" }],
    });
    workDayRepository.findByUserDate.mockResolvedValue(dayRow());
    workDayRepository.findUnsentBefore.mockResolvedValue([
      dayRow({ id: 4, work_date: "2026-12-16", status: "AUTO_CLOSED" }),
    ]);
    visitsRepository.planSummary.mockResolvedValue([
      {
        code: "SHOP", plural: "Shops", count: 3, areas: ["Andheri", "Bandra"],
      },
      {
        code: null, plural: "Others", count: 1, areas: ["Andheri"],
      },
    ]);
    visitsRepository.pointsOn.mockResolvedValue([{ at: "2026-12-17T05:00:00Z", latitude: 19.0861, longitude: 72.8777 }]);
    linksRepository.managerOf.mockResolvedValue(MANAGER);

    // Act
    const today = await service.getToday(USERS.employee);

    // Assert
    expect(workDayClose.closeStaleForUser).toHaveBeenCalledWith(2, 30);
    expect(today).toMatchObject({
      date: "2026-12-17",
      dayTypes: [{ id: 1 }],
      travelModes: [{ id: 2 }],
      day: {
        id: 5, status: "IN_PROGRESS", kmAuto: 1.1, km: 1.1,
      },
      pending: [{ id: 4, status: "AUTO_CLOSED", canSend: true }],
      plan: {
        planned: 4,
        byType: [{ code: "SHOP", plural: "Shops", count: 3 }, { code: null, plural: "Others", count: 1 }],
        areas: ["Andheri", "Bandra"],
      },
      kmSoFar: 1.1,
      reviewer: MANAGER,
    });
  });

  it("returns no day and the km of a finished day", async () => {
    // Arrange
    dayRulesService.catalog.mockResolvedValue({ dayTypes: [], travelModes: [] });
    visitsRepository.planSummary.mockResolvedValue([]);
    visitsRepository.pointsOn.mockResolvedValue([]);

    // Act
    const empty = await service.getToday(USERS.employee);

    // Assert
    expect(empty).toMatchObject({
      day: null, pending: [], kmSoFar: null, plan: { planned: 0 }, reviewer: null,
    });
    expect(service.kmSoFar(dayRow({ status: "SUBMITTED", km_auto: 8, km_reported: null }), []))
      .toBe(8);
    expect(service.kmSoFar(dayRow({ status: "SUBMITTED", km_auto: 8, km_reported: 9 }), [])).toBe(9);
  });

  it("asks the Super Admin to pick a company", async () => {
    // Act
    const run = service.getToday(USERS.superAdmin);

    // Assert
    await expect(run).rejects.toMatchObject({ errorCode: "COMPANY_REQUIRED" });
  });
});

describe("workDay.service companions", () => {
  it("lists the company's people except the caller", async () => {
    // Arrange
    linksRepository.listCompanions.mockResolvedValue([MANAGER]);

    // Act
    const people = await service.companions(USERS.employee);

    // Assert
    expect(people).toEqual([MANAGER]);
    expect(linksRepository.listCompanions).toHaveBeenCalledWith(2, 30);
  });
});

describe("workDay.service start", () => {
  it("starts a field day with companions in one transaction and audits it", async () => {
    // Act
    const day = await service.start(CONTEXT, {
      dayTypeId: 1, travelModeId: 2, companionIds: [20, 20], ...HOME,
    });

    // Assert
    expect(day).toMatchObject({ id: 5, status: "IN_PROGRESS" });
    expect(workDayRepository.insert).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      companyId: 2, userId: 30, workDate: "2026-12-17", sendNow: false, dayTypeId: 1,
    }));
    expect(linksRepository.replaceLinks).toHaveBeenCalledWith(expect.anything(), "companions", {
      companyId: 2, dayId: 5, ids: [20], userId: 30,
    });
    expect(db.transactionLog()).toEqual(["BEGIN", "COMMIT"]);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "DAY_STARTED", entityType: "WorkDay", entityId: 5, companyId: 2, performedBy: 30,
    }));
  });

  it("sends a leave day at once, without location", async () => {
    // Arrange
    dayRulesRepository.findDayType.mockResolvedValue(LEAVE);

    // Act
    await service.start(CONTEXT, { dayTypeId: 5, leaveReason: "Sick" });

    // Assert
    expect(workDayRepository.insert).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      sendNow: true, leaveReason: "Sick",
    }));
  });

  it.each([
    ["a custom leave type", "LEAVE"],
    ["a custom holiday type", "HOLIDAY"],
  ])("sends %s without location even when it is set to need one", async (_name, countsAs) => {
    // Arrange
    dayRulesRepository.findDayType.mockResolvedValue({
      id: 12, code: null, counts_as: countsAs, location_needed: true, is_active: true,
    });

    // Act
    await service.start(CONTEXT, { dayTypeId: 12 });

    // Assert
    expect(workDayRepository.insert).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      sendNow: true, dayTypeId: 12,
    }));
  });

  it("starts without location when the company does not require it", async () => {
    // Arrange
    dayContext.mockResolvedValue(dayCtx({ rules: { locationRequired: false } }));

    // Act
    const day = await service.start(CONTEXT, { dayTypeId: 1 });

    // Assert
    expect(day.id).toBe(5);
  });

  it.each([
    ["an unknown day type", () => dayRulesRepository.findDayType.mockResolvedValue(null), { dayTypeId: 9 }, "VALIDATION_FAILED"],
    ["an inactive day type", () => dayRulesRepository.findDayType.mockResolvedValue({ ...FIELD, is_active: false }), { dayTypeId: 1 }, "VALIDATION_FAILED"],
    ["another company's travel mode", () => {}, { dayTypeId: 1, travelModeId: 77, ...HOME }, "VALIDATION_FAILED"],
    ["a second start", () => workDayRepository.findByUserDate.mockResolvedValue(dayRow()), { dayTypeId: 1, ...HOME }, "DAY_ALREADY_STARTED"],
    ["an unsent day before", () => workDayRepository.findUnsentBefore.mockResolvedValue([dayRow({ work_date: "2026-12-16", status: "AUTO_CLOSED" })]), { dayTypeId: 1, ...HOME }, "DAY_PENDING_PREVIOUS"],
    ["no location", () => {}, { dayTypeId: 1 }, "LOCATION_REQUIRED"],
    ["a companion of another company", () => linksRepository.validCompanionIds.mockResolvedValue([]), { dayTypeId: 1, companionIds: [40], ...HOME }, "VALIDATION_FAILED"],
  ])("refuses %s", async (_name, arrange, body, errorCode) => {
    // Arrange
    arrange();

    // Act
    const run = service.start(CONTEXT, body);

    // Assert
    await expect(run).rejects.toMatchObject({ errorCode });
    expect(workDayRepository.insert).not.toHaveBeenCalled();
  });

  it("lets a locked old day not block today, and ignores it with the rule off", async () => {
    // Arrange
    workDayRepository.findUnsentBefore.mockResolvedValue([dayRow({ work_date: "2026-12-01", status: "AUTO_CLOSED" })]);

    // Act
    await service.start(CONTEXT, { dayTypeId: 1, ...HOME });
    dayContext.mockResolvedValue(dayCtx({ rules: { finishYesterdayFirst: false } }));
    await service.start(CONTEXT, { dayTypeId: 1, ...HOME });

    // Assert
    expect(workDayRepository.insert).toHaveBeenCalledTimes(2);
    expect(workDayRepository.findUnsentBefore).toHaveBeenCalledTimes(1);
  });

  it("turns a race on the unique day into DAY_ALREADY_STARTED and rethrows other errors", async () => {
    // Arrange
    workDayRepository.insert.mockRejectedValueOnce(Object.assign(new Error("dup"), { code: "23505" }));
    workDayRepository.insert.mockRejectedValueOnce(new Error("boom"));

    // Act
    const race = service.start(CONTEXT, { dayTypeId: 1, ...HOME });
    await expect(race).rejects.toMatchObject({ errorCode: "DAY_ALREADY_STARTED" });
    const other = service.start(CONTEXT, { dayTypeId: 1, ...HOME });

    // Assert
    await expect(other).rejects.toThrow("boom");
  });
});
