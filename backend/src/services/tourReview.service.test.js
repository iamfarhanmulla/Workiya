/* eslint-disable @stylistic/max-len -- readable one-line expectations */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/tourProgram.repository");
jest.mock("../repositories/tourProgramWrite.repository");
jest.mock("../repositories/tourPlanData.repository");
jest.mock("./tourContext");
jest.mock("./tourAccess");
jest.mock("./tourProgramLoad");
jest.mock("./tourProgramMine.service");
jest.mock("./tourProgramApply");
jest.mock("./tourAudit");

const tourProgramRepository = require("../repositories/tourProgram.repository");
const writeRepository = require("../repositories/tourProgramWrite.repository");
const tourPlanData = require("../repositories/tourPlanData.repository");
const { tourContext } = require("./tourContext");
const tourAccess = require("./tourAccess");
const { loadOne } = require("./tourProgramLoad");
const mine = require("./tourProgramMine.service");
const apply = require("./tourProgramApply");
const tourAudit = require("./tourAudit");
const service = require("./tourReview.service");
const { USERS } = require("../../test/helpers/apiHarness");

const CONTEXT = { user: USERS.manager, ip: "1.1.1.1", userAgent: "ua" };
const CTX = { companyId: 2, today: "2027-01-04", rules: {} };
const ROW = {
  id: 5, user_id: 30, status: "SUBMITTED", month: "2027-01", review_opened_at: null,
};
const REVIEWER = { canView: true, mayReview: true, isOwner: false };

beforeEach(() => {
  tourProgramRepository.findById.mockResolvedValue(ROW);
  tourProgramRepository.lockById.mockResolvedValue(ROW);
  tourProgramRepository.monthStats.mockResolvedValue([{ visits: 20, linked: 10, completed: 7 }]);
  tourProgramRepository.findForMonth.mockResolvedValue([
    { id: 4, status: "SUBMITTED", submitted_at: "2026-12-20T00:00:00Z" },
    { id: 5, status: "SUBMITTED", submitted_at: "2026-12-21T00:00:00Z" },
    { id: 6, status: "SUBMITTED", submitted_at: "2026-12-22T00:00:00Z" },
    { id: 7, status: "DRAFT", submitted_at: null },
  ]);
  tourPlanData.people.mockResolvedValue([{ id: 30 }]);
  tourContext.mockResolvedValue(CTX);
  tourAccess.accessTo.mockResolvedValue(REVIEWER);
  tourAccess.peopleInScope.mockResolvedValue([{ id: 30 }, { id: 31 }]);
  loadOne.mockResolvedValue({ id: 5, status: "SUBMITTED" });
  mine.changeRequestsOf.mockResolvedValue([]);
  mine.historyOf.mockResolvedValue([]);
  apply.activityTypeFor.mockResolvedValue(1);
  apply.applyApproval.mockResolvedValue({ created: 3, cancelled: 0 });
});

describe("tourReview.getById", () => {
  it("opens a sent plan for a reviewer with navigation, history and last month", async () => {
    // Act
    const result = await service.getById(USERS.manager, 5);

    // Assert
    expect(writeRepository.markOpened).toHaveBeenCalledWith(expect.anything(), 2, 5);
    expect(result).toMatchObject({
      id: 5,
      nav: {
        prevId: 4, nextId: 6, index: 1, total: 3,
      },
      lastMonth: { planned: 20, donePct: 70 },
      history: [],
      changeRequests: [],
    });
    expect(loadOne).toHaveBeenCalledWith(CTX, "2027-01", { id: 30 }, { id: 20, isOwner: false, mayReview: true });
  });

  it("shows the owner their plan without navigation or opening it", async () => {
    // Arrange
    tourAccess.accessTo.mockResolvedValue({ canView: true, mayReview: false, isOwner: true });
    tourProgramRepository.monthStats.mockResolvedValue([]);

    // Act
    const result = await service.getById(USERS.employee, 5);

    // Assert
    expect(writeRepository.markOpened).not.toHaveBeenCalled();
    expect(result.nav).toEqual({
      prevId: null, nextId: null, index: null, total: 0,
    });
    expect(result.lastMonth).toEqual({ planned: null, donePct: null });
  });

  it("hides plans that are missing, out of reach or of a missing person", async () => {
    // Arrange
    tourProgramRepository.findById.mockResolvedValueOnce(null);
    tourAccess.accessTo.mockResolvedValueOnce({ canView: true, mayReview: true, isOwner: false })
      .mockResolvedValueOnce({ canView: false });
    tourPlanData.people.mockResolvedValueOnce([]);

    // Act
    const missing = await service.getById(USERS.manager, 9).catch((e) => e);
    const noPerson = await service.getById(USERS.manager, 5).catch((e) => e);
    const hidden = await service.getById(USERS.manager, 5).catch((e) => e);

    // Assert
    expect([missing, noPerson, hidden].map((e) => e.errorCode)).toEqual(["NOT_FOUND", "NOT_FOUND", "NOT_FOUND"]);
  });

  it("numbers a plan that is not among the sent ones as outside the list", async () => {
    // Act
    const nav = await service.navOf(USERS.manager, CTX, { ...ROW, id: 7 }, true);
    const last = await service.navOf(USERS.manager, CTX, { ...ROW, id: 6 }, true);

    // Assert
    expect(nav).toEqual({
      prevId: null, nextId: null, index: null, total: 3,
    });
    expect(last).toMatchObject({ prevId: 5, nextId: null, index: 2 });
  });
});

describe("tourReview.review", () => {
  it("approves a sent plan and makes the planned visits", async () => {
    // Act
    await service.review(CONTEXT, 5, { decision: "APPROVE" });

    // Assert
    expect(writeRepository.updateProgram).toHaveBeenCalledWith(expect.anything(), 2, 5, {
      status: "APPROVED", reviewedBy: 20, reviewedAt: "NOW", reviewNote: null,
    }, 20);
    expect(apply.applyApproval).toHaveBeenCalledWith(expect.anything(), CTX, expect.objectContaining({
      programId: 5, userId: 30, planMonth: "2027-01-01", activityTypeId: 1,
    }));
    expect(tourAudit.addEvent.mock.calls[0][1]).toBe("APPROVED");
    expect(tourAudit.logTour).toHaveBeenCalledWith(CONTEXT, "TOUR_APPROVED", expect.objectContaining({ after: expect.objectContaining({ created: 3 }) }));
  });

  it("sends back with a note and refuses without one", async () => {
    // Act
    const noNote = await service.review(CONTEXT, 5, { decision: "SEND_BACK", note: "  " }).catch((e) => e);
    await service.review(CONTEXT, 5, { decision: "SEND_BACK", note: " Fix Monday " });

    // Assert
    expect(noNote.errorCode).toBe("VALIDATION_FAILED");
    expect(writeRepository.updateProgram).toHaveBeenCalledWith(expect.anything(), 2, 5, expect.objectContaining({ status: "SENT_BACK", reviewNote: "Fix Monday" }), 20);
    expect(apply.applyApproval).not.toHaveBeenCalled();
    expect(tourAudit.logTour).toHaveBeenCalledWith(CONTEXT, "TOUR_SENT_BACK", expect.anything());
  });

  it("refuses one's own plan, plans out of review reach and plans not waiting", async () => {
    // Arrange
    tourAccess.accessTo
      .mockResolvedValueOnce({ canView: true, mayReview: false, isOwner: true })
      .mockResolvedValueOnce({ canView: true, mayReview: false, isOwner: false });

    // Act
    const own = await service.review(CONTEXT, 5, { decision: "APPROVE" }).catch((e) => e);
    const noRights = await service.review(CONTEXT, 5, { decision: "APPROVE" }).catch((e) => e);
    tourProgramRepository.findById.mockResolvedValueOnce({ ...ROW, status: "APPROVED" });
    const approved = await service.review(CONTEXT, 5, { decision: "APPROVE" }).catch((e) => e);
    tourProgramRepository.lockById.mockResolvedValueOnce({ ...ROW, status: "DRAFT" });
    const changed = await service.review(CONTEXT, 5, { decision: "APPROVE" }).catch((e) => e);

    // Assert
    expect(own.message).toBe("You cannot review your own plan.");
    expect(noRights.message).toBe("You cannot review this plan.");
    expect(approved.errorCode).toBe("INVALID_STATUS_TRANSITION");
    expect(changed.errorCode).toBe("INVALID_STATUS_TRANSITION");
  });
});
