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
const apply = require("./tourProgramApply");
const tourAudit = require("./tourAudit");
const { send, withdraw, sendFields } = require("./tourProgramSend.service");
const { USERS } = require("../../test/helpers/apiHarness");

const CONTEXT = { user: USERS.employee, ip: "1.1.1.1", userAgent: "ua" };
const CTX = { companyId: 2, today: "2027-01-04", rules: { approvalRequired: true } };
const ROW = {
  id: 5, user_id: 30, status: "DRAFT", month: "2027-01", review_opened_at: null,
};
const PROGRAM = { id: 5, status: "DRAFT", totals: { plannedDays: 3 } };

beforeEach(() => {
  mine.plannerContext.mockResolvedValue({ ctx: CTX, person: { id: 30 } });
  mine.ownProgram.mockResolvedValue(PROGRAM);
  tourProgramRepository.lockById.mockResolvedValue(ROW);
  apply.activityTypeFor.mockResolvedValue(1);
  apply.applyApproval.mockResolvedValue({ created: 4, cancelled: 1 });
});

describe("tourProgramSend.send", () => {
  it("sends a draft for approval", async () => {
    // Act
    await send(CONTEXT, { month: "2027-01" });

    // Assert
    expect(writeRepository.updateProgram).toHaveBeenCalledWith(expect.anything(), 2, 5, { status: "SUBMITTED", submittedAt: "NOW", reviewOpenedAt: null }, 30);
    expect(tourAudit.addEvent.mock.calls.map((c) => c[1])).toEqual(["SENT"]);
    expect(tourAudit.logTour.mock.calls.map((c) => c[1])).toEqual(["TOUR_SENT"]);
    expect(apply.applyApproval).not.toHaveBeenCalled();
  });

  it("approves at once when approval is not required", async () => {
    // Arrange
    mine.plannerContext.mockResolvedValue({ ctx: { ...CTX, rules: { approvalRequired: false } }, person: { id: 30 } });

    // Act
    await send(CONTEXT, { month: "2027-01" });

    // Assert
    expect(apply.applyApproval).toHaveBeenCalledWith(expect.anything(), expect.anything(), expect.objectContaining({ programId: 5, planMonth: "2027-01-01", activityTypeId: 1 }));
    expect(tourAudit.addEvent.mock.calls.map((c) => c[1])).toEqual(["SENT", "APPROVED"]);
    expect(tourAudit.logTour.mock.calls.map((c) => c[1])).toEqual(["TOUR_SENT", "TOUR_APPROVED"]);
  });

  it("refuses an empty plan, a missing row and a plan already sent", async () => {
    // Arrange
    mine.ownProgram.mockResolvedValueOnce({ id: null, totals: { plannedDays: 0 } })
      .mockResolvedValueOnce({ id: 5, totals: { plannedDays: 0 } });

    // Act
    const none = await send(CONTEXT, { month: "2027-01" }).catch((e) => e);
    const empty = await send(CONTEXT, { month: "2027-01" }).catch((e) => e);
    tourProgramRepository.lockById.mockResolvedValueOnce(null);
    const gone = await send(CONTEXT, { month: "2027-01" }).catch((e) => e);
    tourProgramRepository.lockById.mockResolvedValueOnce({ ...ROW, status: "SUBMITTED" });
    const sent = await send(CONTEXT, { month: "2027-01" }).catch((e) => e);

    // Assert
    expect(none.errorCode).toBe("TOUR_PROGRAM_EMPTY");
    expect(empty.errorCode).toBe("TOUR_PROGRAM_EMPTY");
    expect(gone.errorCode).toBe("TOUR_PROGRAM_EMPTY");
    expect(sent.errorCode).toBe("INVALID_STATUS_TRANSITION");
  });

  it("describes the fields a send sets", () => {
    // Act / Assert
    expect(sendFields(true)).toMatchObject({ status: "APPROVED", reviewedBy: null, reviewedAt: "NOW" });
  });
});

describe("tourProgramSend.withdraw", () => {
  it("takes a sent plan back while no reviewer opened it", async () => {
    // Arrange
    tourProgramRepository.lockById.mockResolvedValue({ ...ROW, status: "SUBMITTED" });

    // Act
    await withdraw(CONTEXT, { month: "2027-01" });

    // Assert
    expect(writeRepository.updateProgram).toHaveBeenCalledWith(expect.anything(), 2, 5, { status: "DRAFT", submittedAt: null }, 30);
    expect(tourAudit.addEvent.mock.calls[0][1]).toBe("WITHDRAWN");
    expect(tourAudit.logTour.mock.calls[0][1]).toBe("TOUR_WITHDRAWN");
  });

  it("refuses once opened, when not sent or without a plan", async () => {
    // Arrange
    tourProgramRepository.lockById
      .mockResolvedValueOnce({ ...ROW, status: "SUBMITTED", review_opened_at: new Date() })
      .mockResolvedValueOnce(ROW);
    mine.ownProgram.mockResolvedValueOnce(PROGRAM).mockResolvedValueOnce(PROGRAM).mockResolvedValueOnce({ id: null });

    // Act
    const opened = await withdraw(CONTEXT, { month: "2027-01" }).catch((e) => e);
    const draft = await withdraw(CONTEXT, { month: "2027-01" }).catch((e) => e);
    const none = await withdraw(CONTEXT, { month: "2027-01" }).catch((e) => e);

    // Assert
    expect(opened).toMatchObject({ errorCode: "TOUR_PROGRAM_LOCKED", message: "Your reviewer has already opened this plan." });
    expect(draft.message).toBe("This plan is not waiting for review.");
    expect(none.message).toBe("This plan was not sent.");
  });
});
