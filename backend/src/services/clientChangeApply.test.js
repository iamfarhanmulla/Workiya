/* eslint-disable @stylistic/max-len -- readable one-line expectations */
jest.mock("../repositories/clientChangeData.repository");
jest.mock("../repositories/activity.repository");
jest.mock("../repositories/territory.repository");
jest.mock("./account.service");
jest.mock("./companySetup.service");
jest.mock("../repositories/clientChangeInfo.repository");

const dataRepository = require("../repositories/clientChangeData.repository");
const activityRepository = require("../repositories/activity.repository");
const territoryRepository = require("../repositories/territory.repository");
const accountService = require("./account.service");
const companySetup = require("./companySetup.service");
const { prepare } = require("./clientChangeApply");

const CTX = { companyId: 2, userId: 20 };
const TARGET = { companyId: 2, accountId: 50, userId: 20 };
const PENDING = {
  id: 50, name: "Alpha Stores", phone_number: "999", client_type_id: 1, category_id: 5, area_id: 7, list_status: "PENDING",
};
const NEW_ROW = {
  id: 9, request_type: "NEW", requested_by: 30, changes: {},
};
const TX = { query: jest.fn() };

beforeEach(() => {
  companySetup.getFeatures.mockResolvedValue({ territory: true });
  accountService.checkedClassification.mockImplementation(async (companyId, body, before) => ({
    clientTypeId: body.clientTypeId ?? before.client_type_id, categoryId: body.categoryId ?? before.category_id, areaId: body.areaId ?? before.area_id,
  }));
  activityRepository.checkReferences.mockResolvedValue(true);
});

describe("clientChangeApply NEW", () => {
  it("approves with corrections, assigns and follows the area", async () => {
    // Act
    const plan = await prepare(CTX, NEW_ROW, PENDING, { decision: "APPROVE", edits: { categoryId: 6, assignTo: 31 } });
    await plan.run(TX);

    // Assert
    expect(plan.status).toBe("APPROVED");
    expect(dataRepository.applyFields).toHaveBeenCalledWith(TX, TARGET, { categoryId: 6 });
    expect(dataRepository.setListStatus).toHaveBeenCalledWith(TX, TARGET, "LISTED", true);
    expect(dataRepository.addAssignment).toHaveBeenCalledWith(TX, TARGET, 31);
    expect(territoryRepository.syncAreaAssignments).toHaveBeenCalledWith(2, { accountIds: [50] }, 20, TX);
  });

  it("refuses an inactive person to assign to", async () => {
    // Arrange
    activityRepository.checkReferences.mockResolvedValue(false);

    // Act
    const error = await prepare(CTX, NEW_ROW, PENDING, { decision: "APPROVE", edits: { assignTo: 99 } }).catch((e) => e);

    // Assert
    expect(error.status).toBe(400);
  });

  it("merges into the existing client, copying the chosen details", async () => {
    // Arrange
    dataRepository.findAccount.mockResolvedValue({ id: 4, list_status: "LISTED", client_type_id: 1 });

    // Act
    const plan = await prepare(CTX, NEW_ROW, PENDING, {
      decision: "MERGE", mergeIntoAccountId: 4, applyToExisting: ["phoneNumber", "categoryId"],
    });
    await plan.run(TX);

    // Assert
    expect(plan).toMatchObject({ status: "MERGED", duplicateOfAccountId: 4, appliedFields: ["phoneNumber", "categoryId"] });
    expect(dataRepository.applyFields).toHaveBeenCalledWith(TX, { ...TARGET, accountId: 4 }, { phoneNumber: "999", categoryId: 5 });
    expect(dataRepository.mergeInto).toHaveBeenCalledWith(TX, TARGET, 4);
    expect(dataRepository.softDelete).toHaveBeenCalledWith(TX, TARGET);
  });

  it("refuses to merge into itself or a waiting client", async () => {
    // Arrange
    dataRepository.findAccount.mockResolvedValue({ id: 51, list_status: "PENDING" });

    // Act
    const error = await prepare(CTX, NEW_ROW, PENDING, { decision: "MERGE", mergeIntoAccountId: 51 }).catch((e) => e);

    // Assert
    expect(error.message).toBe("Choose the existing client to keep.");
  });

  it("rejects: the client stays but is rejected and off", async () => {
    // Act
    const plan = await prepare(CTX, NEW_ROW, PENDING, { decision: "REJECT" });
    await plan.run(TX);

    // Assert
    expect(plan.status).toBe("REJECTED");
    expect(dataRepository.setListStatus).toHaveBeenCalledWith(TX, TARGET, "REJECTED", false);
  });
});

describe("clientChangeApply EDIT and REMOVE", () => {
  const EDIT_ROW = {
    id: 9, request_type: "EDIT", changes: { phoneNumber: { from: "1", to: "2" }, areaId: { from: 7, to: 8 } },
  };
  const LISTED = { ...PENDING, list_status: "LISTED", phone_number: "1" };

  it("approves some fields as PARTLY_APPROVED", async () => {
    // Act
    const plan = await prepare(CTX, EDIT_ROW, LISTED, { decision: "APPROVE", fields: ["phoneNumber"] });
    await plan.run(TX);

    // Assert
    expect(plan).toMatchObject({
      status: "PARTLY_APPROVED", appliedFields: ["phoneNumber"], before: { phoneNumber: "1" }, after: { phoneNumber: "2" },
    });
    expect(dataRepository.applyFields).toHaveBeenCalledWith(TX, TARGET, { phoneNumber: "2" });
    expect(territoryRepository.syncAreaAssignments).not.toHaveBeenCalled();
  });

  it("approves all fields and follows a new area", async () => {
    // Act
    const plan = await prepare(CTX, EDIT_ROW, LISTED, { decision: "APPROVE" });
    await plan.run(TX);

    // Assert
    expect(plan.status).toBe("APPROVED");
    expect(dataRepository.applyFields).toHaveBeenCalledWith(TX, TARGET, { phoneNumber: "2", areaId: 8 });
    expect(territoryRepository.syncAreaAssignments).toHaveBeenCalled();
  });

  it("refuses fields that were not asked, and MERGE on an edit", async () => {
    // Act
    const extra = await prepare(CTX, EDIT_ROW, LISTED, { decision: "APPROVE", fields: ["name"] }).catch((e) => e);
    const merge = await prepare(CTX, EDIT_ROW, LISTED, { decision: "MERGE" }).catch((e) => e);

    // Assert
    expect(extra.status).toBe(400);
    expect(merge.status).toBe(400);
  });

  it("removes by retiring the client; a rejection changes nothing", async () => {
    // Arrange
    const row = { id: 9, request_type: "REMOVE" };

    // Act
    const approve = await prepare(CTX, row, LISTED, { decision: "APPROVE" });
    await approve.run(TX);
    const reject = await prepare(CTX, row, LISTED, { decision: "REJECT" });
    await reject.run(TX);

    // Assert
    expect(approve.status).toBe("APPROVED");
    expect(dataRepository.retire).toHaveBeenCalledTimes(1);
    expect(reject.status).toBe("REJECTED");
  });
});
