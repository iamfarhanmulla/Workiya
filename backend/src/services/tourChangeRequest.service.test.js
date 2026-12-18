/* eslint-disable @stylistic/max-len -- readable one-line expectations */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/tourChangeRequest.repository");
jest.mock("./tourProgramMine.service");
jest.mock("./tourDayInput");
jest.mock("./tourAudit");
jest.mock("./tourChangeDto");

const changeRepository = require("../repositories/tourChangeRequest.repository");
const mine = require("./tourProgramMine.service");
const dayInput = require("./tourDayInput");
const tourAudit = require("./tourAudit");
const { toChangeRequests } = require("./tourChangeDto");
const service = require("./tourChangeRequest.service");
const { USERS } = require("../../test/helpers/apiHarness");

const CONTEXT = { user: USERS.employee, ip: "1.1.1.1", userAgent: "ua" };
const CTX = { companyId: 2, today: "2027-01-04", rules: { changeMode: "WITH_APPROVAL" } };
const FIELD = { id: 1, name: "Field work", visitsExpected: true };
const PROGRAM = {
  id: 5,
  month: "2027-01",
  status: "APPROVED",
  days: [
    {
      date: "2027-01-05", planned: true, dayType: FIELD, areas: [{ id: 7, name: "Hill" }], clients: [{ id: 1 }, { id: 2 }],
    },
    {
      date: "2027-01-06", planned: true, dayType: FIELD, areas: [], clients: [],
    },
    {
      date: "2027-01-07", planned: true, dayType: { id: 2, name: "Meeting", visitsExpected: false }, areas: [], clients: [],
    },
    {
      date: "2027-01-08", planned: false, dayType: null, areas: [], clients: [],
    },
  ],
};
const BODY = {
  month: "2027-01", date: "2027-01-05", dayTypeId: 1, accountIds: [2], reasonCode: "ROUTE_CHANGE", moveRemovedTo: "2027-01-06",
};

beforeEach(() => {
  mine.plannerContext.mockResolvedValue({ ctx: CTX, person: { id: 30 } });
  mine.ownProgram.mockResolvedValue(PROGRAM);
  dayInput.checkDayInput.mockResolvedValue({
    dayTypeId: 1, areaIds: [], accountIds: [2], jointUserId: null, note: null,
  });
  changeRepository.insert.mockResolvedValue(4);
  changeRepository.findById.mockResolvedValue({ id: 4 });
  toChangeRequests.mockResolvedValue([{ id: 4, status: "PENDING" }]);
});

describe("tourChangeRequest.create", () => {
  it("records a request with the approved day as it was", async () => {
    // Act
    const result = await service.create(CONTEXT, BODY);

    // Assert
    expect(result).toEqual({ id: 4, status: "PENDING" });
    expect(changeRepository.insert).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      programId: 5,
      date: "2027-01-05",
      moveRemovedTo: "2027-01-06",
      accountIds: [2],
      before: {
        dayTypeId: 1, name: "Field work", areas: [{ id: 7, name: "Hill" }], accountIds: [1, 2],
      },
    }));
    expect(tourAudit.addEvent.mock.calls[0][1]).toBe("CHANGE_REQUESTED");
    expect(tourAudit.logTour).toHaveBeenCalledWith(CONTEXT, "TOUR_CHANGE_REQUESTED", expect.objectContaining({ entityType: "TOUR_CHANGE_REQUEST", entityId: 4 }));
  });

  it("refuses a second waiting request for the date", async () => {
    // Arrange
    changeRepository.insert.mockRejectedValue(Object.assign(new Error("dup"), { code: "23505" }));

    // Act
    const error = await service.create(CONTEXT, BODY).catch((e) => e);

    // Assert
    expect(error.errorCode).toBe("TOUR_CHANGE_PENDING");
  });

  it("rethrows other database errors", async () => {
    // Arrange
    changeRepository.insert.mockRejectedValue(new Error("down"));

    // Act
    const error = await service.create(CONTEXT, BODY).catch((e) => e);

    // Assert
    expect(error.message).toBe("down");
  });

  it("refuses other months, missing reasons, bad move days and plans that are not approved", async () => {
    // Act
    const month = await service.create(CONTEXT, { ...BODY, month: "2027-02" }).catch((e) => e);
    const other = await service.create(CONTEXT, { ...BODY, reasonCode: "OTHER", note: " " }).catch((e) => e);
    const nonField = await service.create(CONTEXT, { ...BODY, moveRemovedTo: "2027-01-07" }).catch((e) => e);
    const same = await service.create(CONTEXT, { ...BODY, moveRemovedTo: "2027-01-05" }).catch((e) => e);
    mine.ownProgram.mockResolvedValueOnce({ ...PROGRAM, status: "DRAFT" });
    const draft = await service.create(CONTEXT, BODY).catch((e) => e);
    mine.plannerContext.mockResolvedValueOnce({ ctx: { ...CTX, rules: { changeMode: "FREELY" } }, person: { id: 30 } });
    const freely = await service.create(CONTEXT, BODY).catch((e) => e);
    mine.plannerContext.mockResolvedValueOnce({ ctx: { ...CTX, rules: { changeMode: "NEVER" } }, person: { id: 30 } });
    const never = await service.create(CONTEXT, BODY).catch((e) => e);

    // Assert
    expect(month.message).toBe("Pick a date of this month.");
    expect(other.message).toBe("Say why the day changes.");
    expect(nonField.errorCode).toBe("VALIDATION_FAILED");
    expect(same.errorCode).toBe("VALIDATION_FAILED");
    expect(draft.message).toBe("Only an approved plan takes change requests.");
    expect(freely.message).toBe("Change the day directly.");
    expect(never.message).toBe("This plan is approved and cannot be changed.");
  });

  it("takes an unplanned date and no move day", async () => {
    // Act
    await service.create(CONTEXT, {
      ...BODY, date: "2027-01-08", moveRemovedTo: null, note: "  x ",
    });

    // Assert
    expect(changeRepository.insert).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ before: null, moveRemovedTo: null, note: "x" }));
    expect(service.snapshotOf(undefined)).toBeNull();
    expect(service.requestAccess(CTX, USERS.employee).mayDecide()).toBe(false);
  });
});
