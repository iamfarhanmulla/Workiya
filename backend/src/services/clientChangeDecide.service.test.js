/* eslint-disable @stylistic/max-len -- readable one-line expectations */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/clientChangeRequest.repository");
jest.mock("../repositories/clientChangeData.repository");
jest.mock("./clientChangeRules.service");
jest.mock("./clientChangeAccess");
jest.mock("./clientChangeApply");
jest.mock("./clientChangeAudit");

const requestRepository = require("../repositories/clientChangeRequest.repository");
const dataRepository = require("../repositories/clientChangeData.repository");
const rulesService = require("./clientChangeRules.service");
const { mayDecide } = require("./clientChangeAccess");
const { prepare } = require("./clientChangeApply");
const { logChange } = require("./clientChangeAudit");
const service = require("./clientChangeDecide.service");
const { DEFAULT_CLIENT_CHANGE_RULES: RULES } = require("../constants/clientChanges");
const { USERS } = require("../../test/helpers/apiHarness");

const CONTEXT = { user: USERS.manager, ip: "1.1.1.1", userAgent: "ua" };
const ROW = {
  id: 9, request_type: "EDIT", status: "PENDING", account_id: 4, requested_by: 30, changes: {}, duplicate_hint: null,
};
const run = jest.fn();

beforeEach(() => {
  rulesService.rulesFor.mockResolvedValue(RULES);
  mayDecide.mockResolvedValue(true);
  requestRepository.findById.mockResolvedValue(ROW);
  requestRepository.lock.mockResolvedValue({ id: 9, status: "PENDING" });
  dataRepository.findAccount.mockResolvedValue({ id: 4 });
  prepare.mockResolvedValue({
    status: "PARTLY_APPROVED", appliedFields: ["phoneNumber"], before: { phoneNumber: "1" }, after: { phoneNumber: "2" }, run,
  });
});

describe("clientChangeDecide.decide", () => {
  it("runs the decision in a transaction, stores it and audits old and new values", async () => {
    // Act
    await service.decide(CONTEXT, 9, { decision: "APPROVE", fields: ["phoneNumber"], note: " ok " });

    // Assert
    expect(prepare).toHaveBeenCalledWith({ companyId: 2, userId: 20 }, ROW, { id: 4 }, expect.objectContaining({ decision: "APPROVE" }));
    expect(run).toHaveBeenCalled();
    expect(requestRepository.setStatus).toHaveBeenCalledWith(expect.anything(), {
      companyId: 2, id: 9, status: "PARTLY_APPROVED", userId: 20, note: "ok", appliedFields: ["phoneNumber"], duplicateOfAccountId: null,
    });
    expect(logChange).toHaveBeenCalledWith(CONTEXT, "CLIENT_CHANGE_PARTLY_APPROVED", expect.objectContaining({
      entityId: 9,
      before: { status: "PENDING", accountId: 4, fields: { phoneNumber: "1" } },
      after: expect.objectContaining({ status: "PARTLY_APPROVED", phoneNumber: "2" }),
    }));
  });

  it("refuses what the person cannot decide, decided requests and a reject without a note", async () => {
    // Arrange
    mayDecide.mockResolvedValueOnce(false);
    requestRepository.findById.mockResolvedValueOnce(ROW).mockResolvedValueOnce({ ...ROW, status: "APPROVED" });

    // Act
    const notAllowed = await service.decide(CONTEXT, 9, { decision: "APPROVE" }).catch((e) => e);
    const decided = await service.decide(CONTEXT, 9, { decision: "APPROVE" }).catch((e) => e);
    const noNote = await service.decide(CONTEXT, 9, { decision: "REJECT" }).catch((e) => e);

    // Assert
    expect(notAllowed.status).toBe(403);
    expect(decided.status).toBe(422);
    expect(noNote.status).toBe(400);
    expect(run).not.toHaveBeenCalled();
  });

  it("stops when another approver decided first", async () => {
    // Arrange
    requestRepository.lock.mockResolvedValue({ id: 9, status: "APPROVED" });

    // Act
    const error = await service.decide(CONTEXT, 9, { decision: "APPROVE" }).catch((e) => e);

    // Assert
    expect(error.status).toBe(422);
    expect(run).not.toHaveBeenCalled();
  });
});

describe("clientChangeDecide location requests", () => {
  const LOCATION = {
    ...ROW, request_type: "LOCATION", changes: { kind: "MOVE", checks: ["WEAK_GPS"] },
  };

  it("audits an approved location with its own event", async () => {
    // Arrange
    requestRepository.findById.mockResolvedValue({ ...LOCATION, changes: { kind: "FIRST", checks: [] } });
    prepare.mockResolvedValue({ status: "APPROVED", appliedFields: ["latitude", "longitude"], run });

    // Act
    await service.decide(CONTEXT, 9, { decision: "APPROVE" });

    // Assert
    expect(logChange).toHaveBeenCalledWith(CONTEXT, "CLIENT_LOCATION_APPROVED", expect.objectContaining({ entityId: 9 }));
  });

  it("skips a location that needs a look in a bulk approval", async () => {
    // Arrange
    requestRepository.findById.mockResolvedValue(LOCATION);

    // Act
    const result = await service.approveMany(CONTEXT, [9]);

    // Assert
    expect(result).toEqual({ approved: [], skipped: [{ id: 9, reason: "NEEDS_LOOK" }] });
    expect(prepare).not.toHaveBeenCalled();
  });
});

describe("clientChangeDecide.approveMany", () => {
  it("approves the clean ones and says why the others were skipped", async () => {
    // Arrange
    requestRepository.findById.mockImplementation(async (companyId, id) => ({
      1: ROW,
      2: { ...ROW, id: 2, duplicate_hint: [{ id: 5 }] },
      3: { ...ROW, id: 3, status: "REJECTED" },
      4: null,
      5: { ...ROW, id: 5 },
    })[id]);
    prepare.mockImplementation(async (ctx, row) => {
      if (row.id === 5) throw Object.assign(new Error("Client gone."), { status: 400, errorCode: "VALIDATION_FAILED" });
      return { status: "APPROVED", run };
    });

    // Act
    const result = await service.approveMany(CONTEXT, [1, 2, 3, 4, 5, 1]);

    // Assert
    expect(result).toEqual({
      approved: [1],
      skipped: [
        { id: 2, reason: "POSSIBLE_DUPLICATE" },
        { id: 3, reason: "ALREADY_DECIDED" },
        { id: 4, reason: "NOT_FOUND" },
        { id: 5, reason: "VALIDATION_FAILED", message: "Client gone." },
      ],
    });
  });

  it("skips requests the approver does not decide", async () => {
    // Arrange
    mayDecide.mockResolvedValue(false);

    // Act
    const result = await service.approveMany(CONTEXT, [9]);

    // Assert
    expect(result.skipped).toEqual([{ id: 9, reason: "NOT_ALLOWED" }]);
  });
});
