/* eslint-disable @stylistic/max-len -- readable one-line expectations */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/tourProgramExtras.repository");
jest.mock("./tourReview.service");
jest.mock("./tourAudit");

const extras = require("../repositories/tourProgramExtras.repository");
const reviewService = require("./tourReview.service");
const tourAudit = require("./tourAudit");
const AppError = require("../utils/AppError");
const service = require("./tourComments.service");
const { USERS } = require("../../test/helpers/apiHarness");

const CONTEXT = { user: USERS.manager, ip: "1.1.1.1", userAgent: "ua" };
const FOUND = { ctx: { companyId: 2 }, row: { id: 5, status: "SUBMITTED", month: "2027-01" } };

describe("tourComments.approveMany", () => {
  it("approves what it can and skips the rest with the reason", async () => {
    // Arrange
    reviewService.review
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new AppError(422, "INVALID_STATUS_TRANSITION", "Not waiting"));

    // Act
    const result = await service.approveMany(CONTEXT, [5, 6, 5]);

    // Assert
    expect(result).toEqual({ approved: [5], skipped: [{ id: 6, reason: "Not waiting" }] });
    expect(reviewService.review).toHaveBeenCalledWith(CONTEXT, 5, { decision: "APPROVE", companyId: 2 });
  });

  it("rethrows unexpected errors", async () => {
    // Arrange
    reviewService.review.mockRejectedValueOnce(new Error("boom"));

    // Act
    const error = await service.approveMany(CONTEXT, [5]).catch((e) => e);

    // Assert
    expect(error.message).toBe("boom");
  });
});

describe("tourComments comments", () => {
  it("adds a comment on a date of a waiting plan", async () => {
    // Arrange
    reviewService.reviewable.mockResolvedValue(FOUND);
    extras.insertComment.mockResolvedValue(9);
    extras.commentsFor.mockResolvedValue([{
      id: 9, work_date: "2027-01-05", body: "Add Lake", created_by: 20, created_at: null, by_json: { id: 20 },
    }]);

    // Act
    const comment = await service.addComment(CONTEXT, 5, { date: "2027-01-05", body: " Add Lake " });

    // Assert
    expect(extras.insertComment).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ body: "Add Lake", programId: 5 }));
    expect(comment).toMatchObject({ id: 9, canDelete: true });
    expect(tourAudit.logTour).toHaveBeenCalledWith(CONTEXT, "TOUR_COMMENT_ADDED", expect.anything());
  });

  it("refuses comments on other months or plans not waiting", async () => {
    // Arrange
    reviewService.reviewable.mockResolvedValueOnce(FOUND)
      .mockResolvedValueOnce({ ...FOUND, row: { ...FOUND.row, status: "APPROVED" } });

    // Act
    const month = await service.addComment(CONTEXT, 5, { date: "2027-02-05", body: "x" }).catch((e) => e);
    const status = await service.addComment(CONTEXT, 5, { date: "2027-01-05", body: "x" }).catch((e) => e);

    // Assert
    expect(month.errorCode).toBe("VALIDATION_FAILED");
    expect(status.errorCode).toBe("INVALID_STATUS_TRANSITION");
  });

  it("lets only the author remove a comment", async () => {
    // Arrange
    extras.findComment
      .mockResolvedValueOnce({ id: 9, tour_program_id: 5, created_by: 20 })
      .mockResolvedValueOnce({ id: 9, tour_program_id: 5, created_by: 10 })
      .mockResolvedValueOnce(null);

    // Act
    const removed = await service.deleteComment(CONTEXT, 9);
    const other = await service.deleteComment(CONTEXT, 9).catch((e) => e);
    const missing = await service.deleteComment(CONTEXT, 9).catch((e) => e);

    // Assert
    expect(removed).toEqual({ id: 9 });
    expect(extras.deleteComment).toHaveBeenCalledWith(2, 9, 20);
    expect(other.errorCode).toBe("FORBIDDEN");
    expect(missing.errorCode).toBe("NOT_FOUND");
  });
});
