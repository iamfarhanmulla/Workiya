/* eslint-disable @stylistic/max-len -- readable one-line expectations */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/clientChangeRequest.repository");
jest.mock("../repositories/clientChangeData.repository");
jest.mock("../repositories/fieldVisit.repository");
jest.mock("./account.service");
jest.mock("./clientChangeInput");
jest.mock("./clientDuplicates.service");
jest.mock("./fieldVisit.service");
jest.mock("./clientChangeAudit");
jest.mock("./clientChangeRules.service");

const db = require("../config/db");
const requestRepository = require("../repositories/clientChangeRequest.repository");
const dataRepository = require("../repositories/clientChangeData.repository");
const fieldVisitRepository = require("../repositories/fieldVisit.repository");
const accountService = require("./account.service");
const changeInput = require("./clientChangeInput");
const duplicates = require("./clientDuplicates.service");
const fieldVisits = require("./fieldVisit.service");
const { logChange } = require("./clientChangeAudit");
const rulesService = require("./clientChangeRules.service");
const service = require("./clientChangeRequest.service");
const { DEFAULT_CLIENT_CHANGE_RULES: RULES } = require("../constants/clientChanges");
const { USERS } = require("../../test/helpers/apiHarness");

const CONTEXT = { user: USERS.employee, ip: "1.1.1.1", userAgent: "ua" };
const LISTED = { id: 4, list_status: "LISTED", name: "Alpha" };
const ROW = {
  id: 9, request_type: "NEW", status: "PENDING", account_id: 50, requested_by: 30, created_at: "2026-12-19T05:00:00Z", changes: {}, visit_count: 0,
};

beforeEach(() => {
  rulesService.rulesFor.mockResolvedValue({ ...RULES, removalReasons: [...RULES.removalReasons] });
  rulesService.isDuplicateReason.mockImplementation((r) => r === "Duplicate");
  changeInput.forNew.mockResolvedValue({ name: "Delta", clientTypeId: 1 });
  changeInput.forEdit.mockResolvedValue({ phoneNumber: { from: "1", to: "2" } });
  duplicates.findCandidates.mockResolvedValue([{ id: 4, name: "Alpha", reason: "SAME_PHONE" }]);
  duplicates.toHint.mockImplementation((list) => list);
  fieldVisits.visitTypeFor.mockResolvedValue(3);
  dataRepository.insertPending.mockResolvedValue(50);
  dataRepository.findAccount.mockResolvedValue(LISTED);
  fieldVisitRepository.insert.mockResolvedValue(77);
  requestRepository.insert.mockResolvedValue(9);
  requestRepository.findById.mockResolvedValue(ROW);
  requestRepository.lock.mockResolvedValue({ id: 9, status: "PENDING" });
});

describe("clientChangeRequest.create", () => {
  it("creates a waiting client, the request with its duplicate hint, and the visit", async () => {
    // Act
    const result = await service.create(CONTEXT, {
      type: "NEW", fields: { name: "Delta" }, source: "VISIT", visitNow: true,
    });

    // Assert
    expect(dataRepository.insertPending).toHaveBeenCalledWith(expect.anything(), 2, { name: "Delta", clientTypeId: 1 }, 30);
    expect(requestRepository.insert).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      type: "NEW", accountId: 50, source: "VISIT", duplicateHint: [{ id: 4, name: "Alpha", reason: "SAME_PHONE" }],
    }));
    expect(fieldVisitRepository.insert).toHaveBeenCalledWith(expect.anything(), {
      companyId: 2, accountId: 50, userId: 30, activityTypeId: 3,
    });
    expect(result).toMatchObject({ activityId: 77, request: { id: 9, type: "NEW" } });
    expect(logChange).toHaveBeenCalledWith(CONTEXT, "CLIENT_CHANGE_REQUESTED", expect.objectContaining({ entityId: 9 }));
    expect(fieldVisits.auditVisit).toHaveBeenCalledWith(CONTEXT, 2, 77, 50);
  });

  it("skips the duplicate check when the rules switch it off", async () => {
    // Arrange
    rulesService.rulesFor.mockResolvedValue({ ...RULES, duplicateCheck: false });

    // Act
    await service.create(CONTEXT, { type: "NEW", fields: { name: "Delta" } });

    // Assert
    expect(duplicates.findCandidates).not.toHaveBeenCalled();
    expect(requestRepository.insert).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ duplicateHint: null, source: "CLIENTS" }));
    expect(fieldVisitRepository.insert).not.toHaveBeenCalled();
  });

  it("asks for an edit of an own client and maps a second one to 409", async () => {
    // Arrange
    const unique = Object.assign(new Error("dup"), { code: "23505" });

    // Act
    await service.create(CONTEXT, {
      type: "EDIT", accountId: 4, fields: { phoneNumber: "2" }, reason: "New number",
    });
    requestRepository.insert.mockRejectedValueOnce(unique);
    const second = await service.create(CONTEXT, {
      type: "EDIT", accountId: 4, fields: { phoneNumber: "2" }, reason: "New number",
    }).catch((e) => e);

    // Assert
    expect(accountService.getById).toHaveBeenCalledWith(USERS.employee, 4);
    expect(requestRepository.insert).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      type: "EDIT", accountId: 4, changes: { phoneNumber: { from: "1", to: "2" } }, reason: "New number",
    }));
    expect(second).toMatchObject({ status: 409, errorCode: "CLIENT_CHANGE_PENDING" });
  });

  it("needs a reason for an edit and a listed client", async () => {
    // Arrange
    dataRepository.findAccount.mockResolvedValueOnce({ ...LISTED, list_status: "PENDING" });

    // Act
    const noReason = await service.create(CONTEXT, { type: "EDIT", accountId: 4, fields: {} }).catch((e) => e);
    const waiting = await service.create(CONTEXT, { type: "REMOVE", accountId: 4, removalReason: "Closed" }).catch((e) => e);

    // Assert
    expect(noReason.status).toBe(400);
    expect(waiting.status).toBe(404);
  });

  it("asks to remove with the rules' spelling, and a duplicate needs its client", async () => {
    // Act
    await service.create(CONTEXT, { type: "REMOVE", accountId: 4, removalReason: "moved away" });
    const noTarget = await service.create(CONTEXT, { type: "REMOVE", accountId: 4, removalReason: "Duplicate" }).catch((e) => e);
    const unknown = await service.create(CONTEXT, { type: "REMOVE", accountId: 4, removalReason: "Bored" }).catch((e) => e);

    // Assert
    expect(requestRepository.insert).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      type: "REMOVE", removalReason: "Moved away", duplicateOfAccountId: null,
    }));
    expect(noTarget.message).toBe("Choose the client this one duplicates.");
    expect(unknown.message).toBe("Choose one of the reasons for removing.");
  });

  it("refuses the Super Admin and switched-off companies", async () => {
    // Arrange
    rulesService.rulesFor.mockResolvedValue({ ...RULES, enabled: false });

    // Act
    const superAdmin = await service.create({ ...CONTEXT, user: USERS.superAdmin }, { type: "NEW", companyId: 2 }).catch((e) => e);
    const off = await service.create(CONTEXT, { type: "NEW", fields: { name: "X" } }).catch((e) => e);

    // Assert
    expect(superAdmin.status).toBe(403);
    expect(off.errorCode).toBe("CLIENT_CHANGES_OFF");
  });
});

describe("clientChangeRequest.withdraw", () => {
  it("withdraws a waiting new client without visits and deletes it", async () => {
    // Act
    await service.withdraw(CONTEXT, 9);

    // Assert
    expect(requestRepository.setStatus).toHaveBeenCalledWith(expect.anything(), {
      companyId: 2, id: 9, status: "WITHDRAWN", userId: 30, decided: false,
    });
    expect(dataRepository.softDelete).toHaveBeenCalledWith(expect.anything(), { companyId: 2, accountId: 50, userId: 30 });
    expect(db.withTransaction).toHaveBeenCalled();
  });

  it("keeps a client with visits as rejected", async () => {
    // Arrange
    requestRepository.findById.mockResolvedValue({ ...ROW, visit_count: 2 });

    // Act
    await service.withdraw(CONTEXT, 9);

    // Assert
    expect(dataRepository.setListStatus).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ accountId: 50 }), "REJECTED", false);
  });

  it("refuses someone else's or a decided request", async () => {
    // Arrange
    requestRepository.findById.mockResolvedValueOnce({ ...ROW, requested_by: 31 })
      .mockResolvedValueOnce({ ...ROW, status: "APPROVED" });

    // Act
    const other = await service.withdraw(CONTEXT, 9).catch((e) => e);
    const decided = await service.withdraw(CONTEXT, 9).catch((e) => e);

    // Assert
    expect(other.status).toBe(404);
    expect(decided.status).toBe(422);
  });
});

describe("clientChangeRequest.listMine", () => {
  it("returns the page with counts per status", async () => {
    // Arrange
    requestRepository.listMine.mockResolvedValue({ rows: [ROW], total: 1, counts: [{ status: "PENDING", n: 1 }] });

    // Act
    const mine = await service.listMine(USERS.employee, { status: "ALL", page: 1, pageSize: 15 });

    // Assert
    expect(mine).toMatchObject({
      total: 1, page: 1, pageSize: 15, counts: { PENDING: 1, APPROVED: 0, ALL: 1 },
    });
    expect(mine.items[0]).toMatchObject({ id: 9, type: "NEW", status: "PENDING" });
  });
});
