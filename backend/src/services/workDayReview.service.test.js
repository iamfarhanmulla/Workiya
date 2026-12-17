/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/workDay.repository");
jest.mock("./audit.service", () => ({ log: jest.fn().mockResolvedValue(undefined) }));
jest.mock("./dayAccess", () => ({
  ...jest.requireActual("./dayAccess"), viewableDay: jest.fn(),
}));

const db = require("../config/db");
const workDayRepository = require("../repositories/workDay.repository");
const audit = require("./audit.service");
const { viewableDay, notFound } = require("./dayAccess");
const service = require("./workDayReview.service");
const { USERS } = require("../../test/helpers/apiHarness");
const { dayRow, dayCtx } = require("../../test/helpers/workDayFixtures");

const CONTEXT = { user: USERS.manager, ip: "10.0.0.1", userAgent: "jest" };

function found(row, access = { canView: true, mayReview: true }) {
  viewableDay.mockResolvedValue({ ctx: dayCtx(), row, access });
  workDayRepository.lockForUpdate.mockResolvedValue({ id: row.id, status: row.status });
}

beforeEach(() => {
  db.reset();
  found(dayRow({ status: "SUBMITTED" }));
  workDayRepository.findById.mockResolvedValue(dayRow({ status: "APPROVED" }));
  workDayRepository.update.mockResolvedValue(1);
});

describe("workDayReview.service review", () => {
  it("approves a sent day and audits it", async () => {
    // Act
    const day = await service.review(CONTEXT, 5, { decision: "APPROVE", companyId: 2 });

    // Assert
    expect(viewableDay).toHaveBeenCalledWith(USERS.manager, 5, 2);
    expect(workDayRepository.update).toHaveBeenCalledWith(expect.anything(), 2, 5, {
      status: "APPROVED", reviewedBy: 20, reviewedAt: "NOW", reviewNote: null,
    }, 20);
    expect(day.status).toBe("APPROVED");
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "DAY_APPROVED", entityId: 5, newValue: { status: "APPROVED", note: null },
    }));
  });

  it("sends a day back with the note", async () => {
    // Arrange
    workDayRepository.findById.mockResolvedValue(dayRow({ status: "SENT_BACK" }));

    // Act
    await service.review(CONTEXT, 5, { decision: "SEND_BACK", note: " Add areas " });

    // Assert
    expect(workDayRepository.update.mock.calls[0][3]).toMatchObject({
      status: "SENT_BACK", reviewNote: "Add areas",
    });
    expect(audit.log.mock.calls[0][0].eventType).toBe("DAY_SENT_BACK");
  });

  it.each([
    ["a send back without note", () => {}, { decision: "SEND_BACK", note: "  " }, "VALIDATION_FAILED"],
    ["one's own day", () => found(dayRow({ status: "SUBMITTED", user_id: 20 })), { decision: "APPROVE" }, "FORBIDDEN"],
    ["a day out of reach", () => found(dayRow({ status: "SUBMITTED" }), { canView: true, mayReview: false }), { decision: "APPROVE" }, "FORBIDDEN"],
    ["a day not waiting for review", () => found(dayRow({ status: "APPROVED" })), { decision: "APPROVE" }, "INVALID_STATUS_TRANSITION"],
  ])("refuses %s", async (_name, arrange, body, errorCode) => {
    // Arrange
    arrange();

    // Act
    const run = service.review(CONTEXT, 5, body);

    // Assert
    await expect(run).rejects.toMatchObject({ errorCode });
    expect(workDayRepository.update).not.toHaveBeenCalled();
  });
});

describe("workDayReview.service approveMany", () => {
  it("approves what it can and skips the rest with a reason", async () => {
    // Arrange
    viewableDay
      .mockResolvedValueOnce({ ctx: dayCtx(), row: dayRow({ id: 5, status: "SUBMITTED" }), access: { mayReview: true } })
      .mockRejectedValueOnce(notFound())
      .mockResolvedValueOnce({ ctx: dayCtx(), row: dayRow({ id: 7, status: "APPROVED" }), access: { mayReview: true } });
    workDayRepository.lockForUpdate.mockResolvedValue({ id: 5, status: "SUBMITTED" });

    // Act
    const result = await service.approveMany(CONTEXT, [5, 6, 7, 5], 2);

    // Assert
    expect(result).toEqual({
      approved: [5],
      skipped: [
        { id: 6, reason: "Daily report not found." },
        { id: 7, reason: "Only a daily report waiting for review can be approved or sent back." },
      ],
    });
  });

  it("asks the Super Admin to name the company first", async () => {
    // Act
    const run = service.approveMany({ ...CONTEXT, user: USERS.superAdmin }, [5]);

    // Assert
    await expect(run).rejects.toMatchObject({ errorCode: "COMPANY_REQUIRED" });
    expect(viewableDay).not.toHaveBeenCalled();
  });

  it("stops on an unexpected error", async () => {
    // Arrange
    viewableDay.mockRejectedValue(new Error("db down"));

    // Act
    const run = service.approveMany(CONTEXT, [5], 2);

    // Assert
    await expect(run).rejects.toThrow("db down");
  });
});

describe("workDayReview.service unlock", () => {
  it("unlocks a locked day and audits it", async () => {
    // Arrange
    found(dayRow({ work_date: "2026-12-01", status: "AUTO_CLOSED" }));
    workDayRepository.findById.mockResolvedValue(dayRow({
      work_date: "2026-12-01", status: "AUTO_CLOSED", unlocked_at: new Date(),
    }));

    // Act
    const day = await service.unlock(CONTEXT, 5, 2);

    // Assert
    expect(workDayRepository.update).toHaveBeenCalledWith(expect.anything(), 2, 5, {
      unlockedBy: 20, unlockedAt: "NOW",
    }, 20);
    expect(day.locked).toBe(false);
    expect(audit.log.mock.calls[0][0]).toMatchObject({ eventType: "DAY_UNLOCKED" });
  });

  it("refuses a day that is not locked", async () => {
    // Arrange
    found(dayRow({ work_date: "2026-12-16", status: "AUTO_CLOSED" }));

    // Act
    const run = service.unlock(CONTEXT, 5, 2);

    // Assert
    await expect(run).rejects.toThrow("This day is not locked.");
  });
});
