/* eslint-disable @stylistic/max-len -- readable one-line test names and fixtures */
jest.mock("../repositories/tourRules.repository");
jest.mock("../repositories/tourProgram.repository");
jest.mock("../repositories/tourActivities.repository");

const tourRulesRepository = require("../repositories/tourRules.repository");
const tourProgramRepository = require("../repositories/tourProgram.repository");
const tourActivities = require("../repositories/tourActivities.repository");
const { activityTypeFor, applyApproval, syncDays } = require("./tourProgramApply");

const CTX = {
  companyId: 2,
  today: "2027-01-04",
  timeZone: "Asia/Kolkata",
  rules: { createPlannedVisits: true, activityTypeId: null },
};
const TX = { query: jest.fn() };

describe("tourProgramApply", () => {
  it("uses the rule's visit type, else the first active one, and none when visits are off", async () => {
    // Arrange
    tourRulesRepository.listActivityTypes.mockResolvedValue([{ id: 1 }, { id: 2 }]);

    // Act / Assert
    expect(await activityTypeFor(CTX)).toBe(1);
    expect(await activityTypeFor({ ...CTX, rules: { createPlannedVisits: true, activityTypeId: 2 } }))
      .toBe(2);
    expect(await activityTypeFor({ ...CTX, rules: { createPlannedVisits: false } })).toBeNull();
  });

  it("refuses planned visits without any visit type", async () => {
    // Arrange
    tourRulesRepository.listActivityTypes.mockResolvedValue([]);

    // Act
    const error = await activityTypeFor(CTX).catch((e) => e);

    // Assert
    expect(error).toMatchObject({ status: 409, errorCode: "VALIDATION_FAILED" });
    expect(error.message).toBe("Create a visit type in Settings first.");
  });

  it("creates visits for the plan's days and cancels other planned visits on approval", async () => {
    // Arrange
    tourProgramRepository.dayIdsOf.mockResolvedValue([8, 9]);
    tourActivities.insertForDays.mockResolvedValue([50, 51, 52]);
    tourActivities.cancelUnlinked.mockResolvedValue([60]);

    // Act
    const result = await applyApproval(TX, CTX, {
      programId: 1, userId: 30, planMonth: "2027-01-01", actorId: 20, activityTypeId: 1,
    });
    const off = await applyApproval(TX, CTX, { programId: 1, activityTypeId: null });

    // Assert
    expect(result).toEqual({ created: 3, cancelled: 1 });
    expect(off).toEqual({ created: 0, cancelled: 0 });
    expect(tourActivities.insertForDays).toHaveBeenCalledWith(TX, expect.objectContaining({
      dayIds: [8, 9], today: "2027-01-04", activityTypeId: 1, actorId: 20,
    }));
    expect(tourActivities.cancelUnlinked).toHaveBeenCalledWith(TX, expect.objectContaining({
      userId: 30, planMonth: "2027-01-01",
    }));
  });

  it("syncs changed days: cancels removed clients and adds new ones", async () => {
    // Arrange
    tourActivities.cancelRemoved.mockResolvedValue([70]);
    tourActivities.insertForDays.mockResolvedValue([71, 72]);

    // Act
    const result = await syncDays(TX, CTX, { dayIds: [8], actorId: 30, activityTypeId: 1 });
    const none = await syncDays(TX, CTX, { dayIds: [], actorId: 30, activityTypeId: 1 });
    const off = await syncDays(TX, CTX, { dayIds: [8], actorId: 30, activityTypeId: null });

    // Assert
    expect(result).toEqual({ created: 2, cancelled: 1 });
    expect(none).toEqual({ created: 0, cancelled: 0 });
    expect(off).toEqual({ created: 0, cancelled: 0 });
    expect(tourActivities.cancelRemoved).toHaveBeenCalledTimes(1);
  });
});
