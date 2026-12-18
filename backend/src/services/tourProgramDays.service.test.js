/* eslint-disable @stylistic/max-len -- readable one-line expectations */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/tourProgram.repository");
jest.mock("../repositories/tourProgramWrite.repository");
jest.mock("./tourProgramMine.service");
jest.mock("./tourDayInput");
jest.mock("./tourProgramApply");
jest.mock("./tourAudit");

const tourProgramRepository = require("../repositories/tourProgram.repository");
const writeRepository = require("../repositories/tourProgramWrite.repository");
const mine = require("./tourProgramMine.service");
const dayInput = require("./tourDayInput");
const apply = require("./tourProgramApply");
const tourAudit = require("./tourAudit");
const service = require("./tourProgramDays.service");
const { USERS } = require("../../test/helpers/apiHarness");

const CONTEXT = { user: USERS.employee, ip: "1.1.1.1", userAgent: "ua" };
const RULES = { changeMode: "WITH_APPROVAL" };
const CTX = { companyId: 2, today: "2027-01-04", rules: RULES };
const INPUT = {
  dayTypeId: 1, areaIds: [7], accountIds: [1], jointUserId: null, note: null,
};
const ROW = {
  id: 5, user_id: 30, status: "DRAFT", month: "2027-01",
};

beforeEach(() => {
  mine.plannerContext.mockResolvedValue({ ctx: CTX, person: { id: 30 } });
  mine.ownProgram.mockResolvedValue({ id: 5, status: "DRAFT" });
  dayInput.checkDayInput.mockResolvedValue(INPUT);
  writeRepository.ensureProgram.mockResolvedValue({ row: ROW, created: true });
  writeRepository.insertDay.mockResolvedValue(8);
  apply.activityTypeFor.mockResolvedValue(1);
});

describe("tourProgramDays.editMode", () => {
  it("allows drafts, free changes after approval, and refuses the rest", () => {
    // Act / Assert
    expect(service.editMode(null, RULES)).toBe("DRAFT");
    expect(service.editMode({ status: "SENT_BACK" }, RULES)).toBe("DRAFT");
    expect(service.editMode({ status: "APPROVED" }, { changeMode: "FREELY" })).toBe("FREELY");
    expect(() => service.editMode({ status: "SUBMITTED" }, RULES)).toThrow("Take it back first");
    expect(() => service.editMode({ status: "APPROVED" }, RULES)).toThrow("Ask for a change instead");
    expect(() => service.editMode({ status: "APPROVED" }, { changeMode: "NEVER" })).toThrow("cannot be changed");
  });
});

describe("tourProgramDays.saveDay", () => {
  it("creates the draft, writes a new day and records events and audit", async () => {
    // Arrange
    tourProgramRepository.lockDay.mockResolvedValue(null);

    // Act
    const result = await service.saveDay(CONTEXT, "2027-01-05", { dayTypeId: 1 });

    // Assert
    expect(result).toEqual({ program: { id: 5, status: "DRAFT" } });
    expect(dayInput.checkDate).toHaveBeenCalledWith(CTX, "2027-01-05");
    expect(writeRepository.insertDay).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ programId: 5, date: "2027-01-05", dayTypeId: 1 }));
    expect(writeRepository.replaceDayLinks).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ dayId: 8, areaIds: [7], accountIds: [1] }));
    expect(tourAudit.addEvent.mock.calls.map((c) => c[1])).toEqual(["CREATED", "DAY_SAVED"]);
    expect(tourAudit.logTour).toHaveBeenCalledWith(CONTEXT, "TOUR_DAY_SAVED", expect.objectContaining({ entityId: 5 }));
    expect(apply.syncDays).not.toHaveBeenCalled();
  });

  it("updates an existing day of an approved plan when changes are free and syncs visits", async () => {
    // Arrange
    mine.plannerContext.mockResolvedValue({ ctx: { ...CTX, rules: { changeMode: "FREELY" } }, person: { id: 30 } });
    writeRepository.ensureProgram.mockResolvedValue({ row: { ...ROW, status: "APPROVED" }, created: false });
    tourProgramRepository.lockDay.mockResolvedValue({ id: 9 });

    // Act
    await service.saveDay(CONTEXT, "2027-01-05", { dayTypeId: 1 });

    // Assert
    expect(writeRepository.updateDay).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ dayId: 9 }));
    expect(apply.syncDays).toHaveBeenCalledWith(expect.anything(), expect.anything(), { dayIds: [9], actorId: 30, activityTypeId: 1 });
    expect(tourAudit.addEvent.mock.calls.map((c) => c[1])).toEqual(["DAY_CHANGED"]);
    expect(tourAudit.logTour).toHaveBeenCalledWith(CONTEXT, "TOUR_DAY_CHANGED", expect.anything());
  });
});

describe("tourProgramDays.clearDay", () => {
  it("removes a planned day and audits it", async () => {
    // Arrange
    tourProgramRepository.findForMonth.mockResolvedValue([{ id: 5 }]);
    tourProgramRepository.lockById.mockResolvedValue(ROW);
    tourProgramRepository.lockDay.mockResolvedValue({ id: 9 });

    // Act
    await service.clearDay(CONTEXT, "2027-01-05");

    // Assert
    expect(writeRepository.deleteDay).toHaveBeenCalledWith(expect.anything(), { companyId: 2, dayId: 9, actorId: 30 });
    expect(tourAudit.addEvent.mock.calls[0][1]).toBe("DAY_CLEARED");
    expect(tourAudit.logTour).toHaveBeenCalledWith(CONTEXT, "TOUR_DAY_CLEARED", expect.anything());
  });

  it("syncs visits when clearing a day of a freely changed plan", async () => {
    // Arrange
    mine.plannerContext.mockResolvedValue({ ctx: { ...CTX, rules: { changeMode: "FREELY" } }, person: { id: 30 } });
    tourProgramRepository.findForMonth.mockResolvedValue([{ id: 5 }]);
    tourProgramRepository.lockById.mockResolvedValue({ ...ROW, status: "APPROVED" });
    tourProgramRepository.lockDay.mockResolvedValue({ id: 9 });

    // Act
    await service.clearDay(CONTEXT, "2027-01-05");

    // Assert
    expect(apply.syncDays).toHaveBeenCalled();
    expect(tourAudit.logTour).toHaveBeenCalledWith(CONTEXT, "TOUR_DAY_CHANGED", expect.anything());
  });

  it("does nothing without a program or a day", async () => {
    // Arrange
    tourProgramRepository.findForMonth.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 5 }]);
    tourProgramRepository.lockById.mockResolvedValue(ROW);
    tourProgramRepository.lockDay.mockResolvedValue(null);

    // Act
    await service.clearDay(CONTEXT, "2027-01-05");
    await service.clearDay(CONTEXT, "2027-01-05");

    // Assert
    expect(writeRepository.deleteDay).not.toHaveBeenCalled();
    expect(tourAudit.logTour).not.toHaveBeenCalled();
  });
});
