/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/workDay.repository");
jest.mock("../repositories/workDayLinks.repository");
jest.mock("../repositories/workDayVisits.repository");
jest.mock("./audit.service", () => ({ log: jest.fn().mockResolvedValue(undefined) }));
jest.mock("./dayContext", () => ({
  ...jest.requireActual("./dayContext"), dayContext: jest.fn(),
}));

const db = require("../config/db");
const workDayRepository = require("../repositories/workDay.repository");
const linksRepository = require("../repositories/workDayLinks.repository");
const visitsRepository = require("../repositories/workDayVisits.repository");
const audit = require("./audit.service");
const { dayContext } = require("./dayContext");
const service = require("./workDayEnd.service");
const { USERS } = require("../../test/helpers/apiHarness");
const { dayRow, dayCtx } = require("../../test/helpers/workDayFixtures");

const CONTEXT = { user: USERS.employee, ip: "10.0.0.1", userAgent: "jest" };
const END = { latitude: 19.086, longitude: 72.8777 };

function stored(row) {
  workDayRepository.findById.mockResolvedValue(row);
  workDayRepository.lockForUpdate.mockResolvedValue({ id: row.id, status: row.status });
}

beforeEach(() => {
  db.reset();
  dayContext.mockResolvedValue(dayCtx());
  stored(dayRow());
  workDayRepository.update.mockResolvedValue(1);
  visitsRepository.plannedNotDone.mockResolvedValue([]);
  visitsRepository.checkInPoints.mockResolvedValue([]);
  linksRepository.validAreaIds.mockImplementation(async (_c, ids) => ids);
});

describe("workDayEnd.service end", () => {
  it("ends an open day, works out km, stores the report and sends it", async () => {
    // Arrange
    visitsRepository.plannedNotDone.mockResolvedValue([
      { activity_id: 11, client_name: "Alpha" }, { activity_id: 12, client_name: "Beta" },
    ]);

    // Act
    await service.end(CONTEXT, 5, {
      ...END,
      kmReported: 3,
      stay: "HQ",
      areaIds: [4, 4],
      missedReasons: [{ activityId: 11, reason: " Closed " }, { activityId: 12, reason: "Away" },
        { activityId: 99, reason: "not of this day" }],
    });

    // Assert
    expect(workDayRepository.update).toHaveBeenCalledWith(expect.anything(), 2, 5, {
      endedAt: "NOW",
      endLatitude: 19.086,
      endLongitude: 72.8777,
      endAccuracyM: null,
      endAddress: null,
      kmReported: 3,
      stay: "HQ",
      kmAuto: 1.1,
      status: "SUBMITTED",
      submittedAt: "NOW",
    }, 30);
    expect(linksRepository.replaceLinks).toHaveBeenCalledWith(expect.anything(), "areas", {
      companyId: 2, dayId: 5, userId: 30, ids: [4],
    });
    expect(linksRepository.replaceMissedReasons).toHaveBeenCalledWith(expect.anything(), {
      companyId: 2,
      dayId: 5,
      userId: 30,
      reasons: [{ activityId: 11, reason: "Closed" }, { activityId: 12, reason: "Away" }],
    });
    expect(db.transactionLog()).toEqual(["BEGIN", "COMMIT"]);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "DAY_ENDED", oldValue: { status: "IN_PROGRESS", autoClosed: false },
    }));
  });

  it("sends an auto-closed day without location, keeping its end and skipping km when off", async () => {
    // Arrange
    stored(dayRow({ work_date: "2026-12-16", status: "AUTO_CLOSED", auto_closed: true }));
    dayContext.mockResolvedValue(dayCtx({ rules: { kmAuto: false } }));

    // Act
    await service.end(CONTEXT, 5, {});

    // Assert
    expect(workDayRepository.update.mock.calls[0][3]).toEqual({
      kmAuto: null, status: "SUBMITTED", submittedAt: "NOW",
    });
    expect(visitsRepository.checkInPoints).not.toHaveBeenCalled();
  });

  it("stores an end place given for an auto-closed day without changing its end time", async () => {
    // Arrange
    stored(dayRow({ work_date: "2026-12-16", status: "AUTO_CLOSED" }));

    // Act
    await service.end(CONTEXT, 5, END);

    // Assert
    expect(workDayRepository.update.mock.calls[0][3]).not.toHaveProperty("endedAt");
    expect(workDayRepository.update.mock.calls[0][3]).toMatchObject({ endLatitude: 19.086 });
  });

  it.each([
    ["someone else's day", () => stored(dayRow({ user_id: 31 })), END, "NOT_FOUND"],
    ["a missing day", () => workDayRepository.findById.mockResolvedValue(null), END, "NOT_FOUND"],
    ["a sent day", () => stored(dayRow({ status: "SUBMITTED" })), END, "INVALID_STATUS_TRANSITION"],
    ["a locked day", () => stored(dayRow({ work_date: "2026-12-01", status: "AUTO_CLOSED" })), END, "DAY_LOCKED"],
    ["no end location", () => {}, {}, "LOCATION_REQUIRED"],
    ["a missing reason", () => visitsRepository.plannedNotDone.mockResolvedValue([{ activity_id: 11, client_name: null }]), END, "VALIDATION_FAILED"],
    ["another company's area", () => linksRepository.validAreaIds.mockResolvedValue([]), { ...END, areaIds: [8] }, "VALIDATION_FAILED"],
  ])("refuses %s", async (_name, arrange, body, errorCode) => {
    // Arrange
    arrange();

    // Act
    const run = service.end(CONTEXT, 5, body);

    // Assert
    await expect(run).rejects.toMatchObject({ errorCode });
    expect(workDayRepository.update).not.toHaveBeenCalled();
  });

  it("names the visits missing a reason", async () => {
    // Arrange
    visitsRepository.plannedNotDone.mockResolvedValue([{ activity_id: 11, client_name: null }]);

    // Act
    const run = service.end(CONTEXT, 5, END);

    // Assert
    await expect(run).rejects.toThrow("Give a reason for each planned visit not done: #11.");
  });

  it("does not ask reasons on a day type without visits", async () => {
    // Arrange
    stored(dayRow({ dt_visits_expected: false }));
    visitsRepository.plannedNotDone.mockResolvedValue([{ activity_id: 11, client_name: "A" }]);

    // Act
    await service.end(CONTEXT, 5, END);

    // Assert
    expect(linksRepository.replaceMissedReasons).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      reasons: [],
    }));
  });

  it("rolls back when the day changed meanwhile", async () => {
    // Arrange
    workDayRepository.lockForUpdate.mockResolvedValue({ id: 5, status: "SUBMITTED" });

    // Act
    const run = service.end(CONTEXT, 5, END);

    // Assert
    await expect(run).rejects.toMatchObject({ errorCode: "INVALID_STATUS_TRANSITION" });
    expect(db.transactionLog()).toEqual(["BEGIN", "ROLLBACK"]);
  });
});

describe("workDayEnd.service visits not in the approved plan", () => {
  const OFF_PLAN = { tp_approved: true, done: 3, done_planned: 1 };

  it("asks why visits were not in the approved plan before sending", async () => {
    // Arrange
    stored(dayRow(OFF_PLAN));

    // Act
    const run = service.end(CONTEXT, 5, END);

    // Assert
    await expect(run).rejects.toMatchObject({
      status: 400,
      errorCode: "VALIDATION_FAILED",
      message: "offPlanReason: Say why these visits were not in your approved plan.",
    });
    expect(workDayRepository.update).not.toHaveBeenCalled();
  });

  it("stores the reason, and the audit entry carries it", async () => {
    // Arrange
    stored(dayRow(OFF_PLAN));
    workDayRepository.findById
      .mockResolvedValueOnce(dayRow(OFF_PLAN))
      .mockResolvedValueOnce(dayRow({ ...OFF_PLAN, status: "SUBMITTED", off_plan_reason: "Urgent call" }));

    // Act
    const day = await service.end(CONTEXT, 5, { ...END, offPlanReason: "Urgent call" });

    // Assert
    expect(workDayRepository.update.mock.calls[0][3]).toMatchObject({ offPlanReason: "Urgent call" });
    expect(day.offPlanReason).toBe("Urgent call");
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({
      newValue: expect.objectContaining({ offPlanReason: "Urgent call" }),
    }));
  });

  it.each([
    ["the company does not flag them", { ...OFF_PLAN }, { flagOffPlan: false }],
    ["the day type expects no visits", { ...OFF_PLAN, dt_visits_expected: false }, {}],
    ["there is no approved plan", { ...OFF_PLAN, tp_approved: false }, {}],
  ])("sends without a reason when %s", async (_name, row, ctx) => {
    // Arrange
    stored(dayRow(row));
    dayContext.mockResolvedValue(dayCtx(ctx));

    // Act
    await service.end(CONTEXT, 5, END);

    // Assert
    expect(workDayRepository.update).toHaveBeenCalled();
  });

  it("keeps a stored reason on edit, and refuses clearing it", async () => {
    // Arrange
    stored(dayRow({
      ...OFF_PLAN, done: 2, status: "SUBMITTED", off_plan_reason: "Asked by the client",
    }));

    // Act
    await service.edit(CONTEXT, 5, { highlight: "Good day" });
    const run = service.edit(CONTEXT, 5, { offPlanReason: null });

    // Assert
    expect(workDayRepository.update.mock.calls[0][3]).toEqual({ highlight: "Good day" });
    await expect(run).rejects.toThrow("offPlanReason: Say why this visit was not in your approved plan.");
  });

  it("stores an empty reason as none", () => {
    // Act / Assert
    expect(service.reportFields({ offPlanReason: "" })).toEqual({ offPlanReason: null });
    expect(service.reportFields({})).toEqual({});
  });
});

describe("workDayEnd.service edit", () => {
  it("re-sends a day that was sent back with the changed fields", async () => {
    // Arrange
    stored(dayRow({ status: "SENT_BACK" }));

    // Act
    await service.edit(CONTEXT, 5, { highlight: "Done", kmReported: null, areaIds: [3] });

    // Assert
    expect(workDayRepository.update).toHaveBeenCalledWith(expect.anything(), 2, 5, {
      highlight: "Done", kmReported: null, status: "SUBMITTED", submittedAt: "NOW",
    }, 30);
    expect(linksRepository.replaceLinks).toHaveBeenCalledWith(expect.anything(), "areas", expect.objectContaining({ ids: [3] }));
    expect(linksRepository.replaceMissedReasons).not.toHaveBeenCalled();
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "DAY_UPDATED", newValue: expect.objectContaining({ resent: true }),
    }));
  });

  it("edits a sent day before review and checks new reasons", async () => {
    // Arrange
    stored(dayRow({ status: "SUBMITTED" }));
    visitsRepository.plannedNotDone.mockResolvedValue([{ activity_id: 11, client_name: "A" }]);

    // Act
    await service.edit(CONTEXT, 5, { missedReasons: [{ activityId: 11, reason: "Rain" }] });

    // Assert
    expect(workDayRepository.update.mock.calls[0][3]).toEqual({});
    expect(linksRepository.replaceMissedReasons).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      reasons: [{ activityId: 11, reason: "Rain" }],
    }));
  });

  it.each([
    ["SUBMITTED", { editAfterSend: false }, "Your company does not allow changes after sending."],
    ["APPROVED", {}, "Only a sent day that is not reviewed yet, or one sent back, can be changed."],
    ["IN_PROGRESS", {}, "Only a sent day that is not reviewed yet, or one sent back, can be changed."],
  ])("refuses to edit a %s day (rules %p)", async (status, rules, message) => {
    // Arrange
    stored(dayRow({ status }));
    dayContext.mockResolvedValue(dayCtx({ rules }));

    // Act
    const run = service.edit(CONTEXT, 5, { highlight: "x" });

    // Assert
    await expect(run).rejects.toThrow(message);
  });
});
