/* eslint-disable @stylistic/max-len -- readable one-line expectations */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/tourProgram.repository");
jest.mock("../repositories/tourChangeRequest.repository");
jest.mock("../repositories/tourProgramWrite.repository");
jest.mock("./tourContext");
jest.mock("./tourAccess");
jest.mock("./tourProgramDays.service");
jest.mock("./tourProgramApply");
jest.mock("./tourAudit");
jest.mock("../repositories/tourPlanData.repository");

const tourProgramRepository = require("../repositories/tourProgram.repository");
const changeRepository = require("../repositories/tourChangeRequest.repository");
const writeRepository = require("../repositories/tourProgramWrite.repository");
const tourPlanData = require("../repositories/tourPlanData.repository");
const { tourContext } = require("./tourContext");
const tourAccess = require("./tourAccess");
const days = require("./tourProgramDays.service");
const apply = require("./tourProgramApply");
const tourAudit = require("./tourAudit");
const service = require("./tourChangeDecide.service");
const { USERS } = require("../../test/helpers/apiHarness");

const MANAGER = { user: USERS.manager, ip: "1.1.1.1", userAgent: "ua" };
const OWNER = { user: USERS.employee, ip: "1.1.1.1", userAgent: "ua" };
const CTX = { companyId: 2, today: "2027-01-04", rules: {} };
const ROW = {
  id: 4,
  company_id: 2,
  tour_program_id: 5,
  user_id: 30,
  month: "2027-01",
  work_date: "2027-01-05",
  status: "PENDING",
  day_type_id: 1,
  area_ids: [7],
  account_ids: [2],
  joint_user_id: null,
  day_note: null,
  move_removed_to: "2027-01-06",
  before_snapshot: { accountIds: [1, 2] },
  user_json: { id: 30 },
};

beforeEach(() => {
  changeRepository.findById.mockResolvedValue(ROW);
  changeRepository.lock.mockResolvedValue({ id: 4, status: "PENDING" });
  tourProgramRepository.lockById.mockResolvedValue({ id: 5, status: "APPROVED" });
  tourProgramRepository.findDays.mockResolvedValue([
    {
      id: 9, work_date: "2027-01-06", dt_visits_expected: true, account_ids: [3], areas: [{ id: 8 }],
    },
  ]);
  tourContext.mockResolvedValue(CTX);
  tourAccess.accessTo.mockResolvedValue({ canView: true, mayReview: true, isOwner: false });
  tourAccess.peopleInScope.mockResolvedValue([{ id: 30 }]);
  days.writeDay.mockResolvedValue(8);
  apply.activityTypeFor.mockResolvedValue(1);
  tourPlanData.accountsByIds.mockResolvedValue([]);
});

describe("tourChangeDecide.decide", () => {
  it("approves: replaces the day, moves removed clients and syncs visits", async () => {
    // Act
    const result = await service.decide(MANAGER, 4, { decision: "APPROVE", note: " ok " });

    // Assert
    expect(days.writeDay).toHaveBeenCalledWith(expect.anything(), CTX, {
      programId: 5,
      date: "2027-01-05",
      input: {
        dayTypeId: 1, areaIds: [7], accountIds: [2], jointUserId: null, note: null,
      },
    }, 20);
    expect(writeRepository.replaceDayLinks).toHaveBeenCalledWith(expect.anything(), {
      companyId: 2, dayId: 9, areaIds: [8], accountIds: [3, 1], actorId: 20,
    });
    expect(apply.syncDays).toHaveBeenCalledWith(expect.anything(), CTX, { dayIds: [8, 9], actorId: 20, activityTypeId: 1 });
    expect(changeRepository.decide).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ status: "APPROVED", note: "ok", byReviewer: true }));
    expect(tourAudit.logTour).toHaveBeenCalledWith(MANAGER, "TOUR_CHANGE_APPROVED", expect.anything());
    expect(result).toMatchObject({ id: 4, canDecide: true });
  });

  it("declines with an optional note", async () => {
    // Act
    await service.decide(MANAGER, 4, { decision: "DECLINE" });

    // Assert
    expect(changeRepository.decide).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ status: "DECLINED", note: null }));
    expect(days.writeDay).not.toHaveBeenCalled();
    expect(tourAudit.addEvent.mock.calls[0][1]).toBe("CHANGE_DECLINED");
  });

  it("refuses missing, own, out of reach, decided and past requests", async () => {
    // Arrange
    changeRepository.findById.mockResolvedValueOnce(null)
      .mockResolvedValueOnce(ROW).mockResolvedValueOnce(ROW)
      .mockResolvedValueOnce({ ...ROW, status: "DECLINED" })
      .mockResolvedValueOnce({ ...ROW, work_date: "2027-01-03" });
    tourAccess.accessTo.mockResolvedValueOnce({ isOwner: true })
      .mockResolvedValueOnce({ isOwner: false, mayReview: false });

    // Act
    const results = [];
    for (let i = 0; i < 5; i += 1) {
      // eslint-disable-next-line no-await-in-loop -- one case after another
      results.push(await service.decide(MANAGER, 4, { decision: "APPROVE" }).catch((e) => e.errorCode));
    }

    // Assert
    expect(results).toEqual(["NOT_FOUND", "FORBIDDEN", "NOT_FOUND", "INVALID_STATUS_TRANSITION", "TOUR_DAY_PAST"]);
  });

  it("refuses when the plan or the move day changed meanwhile", async () => {
    // Arrange
    tourProgramRepository.lockById.mockResolvedValueOnce({ id: 5, status: "SUBMITTED" });
    changeRepository.lock.mockResolvedValueOnce({ id: 4, status: "PENDING" })
      .mockResolvedValueOnce({ id: 4, status: "PENDING" })
      .mockResolvedValueOnce({ id: 4, status: "CANCELLED" });
    tourProgramRepository.findDays.mockResolvedValueOnce([]);

    // Act
    const notApproved = await service.decide(MANAGER, 4, { decision: "APPROVE" }).catch((e) => e);
    const noTarget = await service.decide(MANAGER, 4, { decision: "APPROVE" }).catch((e) => e);
    const decided = await service.decide(MANAGER, 4, { decision: "DECLINE" }).catch((e) => e);

    // Assert
    expect(notApproved.message).toBe("The plan is not approved.");
    expect(noTarget.errorCode).toBe("VALIDATION_FAILED");
    expect(decided.message).toBe("This request was already decided.");
  });

  it("does not move anything when no client was removed", async () => {
    // Arrange
    const tx = { query: jest.fn() };

    // Act
    const moved = await service.moveRemoved(tx, CTX, { ...ROW, before_snapshot: { accountIds: [2] } }, 20);
    const noTarget = await service.moveRemoved(tx, CTX, { ...ROW, move_removed_to: null }, 20);

    // Assert
    expect(moved).toEqual([]);
    expect(noTarget).toEqual([]);
  });
});

describe("tourChangeDecide.cancel and list", () => {
  it("cancels the planner's own waiting request", async () => {
    // Act
    const result = await service.cancel(OWNER, 4);

    // Assert
    expect(changeRepository.decide).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ status: "CANCELLED", byReviewer: false }));
    expect(tourAudit.logTour).toHaveBeenCalledWith(OWNER, "TOUR_CHANGE_CANCELLED", expect.anything());
    expect(result).toMatchObject({ id: 4, canCancel: true, canDecide: false });
  });

  it("refuses someone else's or a decided request", async () => {
    // Arrange
    changeRepository.findById.mockResolvedValueOnce(ROW).mockResolvedValueOnce({ ...ROW, status: "APPROVED" });

    // Act
    const other = await service.cancel(MANAGER, 4).catch((e) => e);
    const decided = await service.cancel(OWNER, 4).catch((e) => e);

    // Assert
    expect(other.errorCode).toBe("NOT_FOUND");
    expect(decided.errorCode).toBe("INVALID_STATUS_TRANSITION");
  });

  it("lists waiting requests of the reviewer's people", async () => {
    // Arrange
    changeRepository.list.mockResolvedValue([ROW]);

    // Act
    const pending = await service.list(USERS.manager, { month: "2027-01" });
    const all = await service.list(USERS.manager, { status: "ALL" });
    tourAccess.peopleInScope.mockResolvedValueOnce([]);
    const none = await service.list(USERS.manager, {});

    // Assert
    expect(changeRepository.list).toHaveBeenNthCalledWith(1, 2, { userIds: [30], planMonth: "2027-01-01", status: "PENDING" });
    expect(changeRepository.list).toHaveBeenNthCalledWith(2, 2, { userIds: [30], planMonth: null, status: null });
    expect(pending.items[0]).toMatchObject({ id: 4, canDecide: true });
    expect(all.items).toHaveLength(1);
    expect(none).toEqual({ items: [] });
  });
});
