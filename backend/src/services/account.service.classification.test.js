jest.mock("../repositories/account.repository");
jest.mock("../repositories/accountAssignment.repository");
jest.mock("./audit.service");
jest.mock("./customFields.service");
jest.mock("./companyContext");
jest.mock("./companySetup.service");
jest.mock("../repositories/clientType.repository");
jest.mock("../repositories/territory.repository");

const accountRepository = require("../repositories/account.repository");
const assignmentRepository = require("../repositories/accountAssignment.repository");
const customFieldsService = require("./customFields.service");
const { requireCompanyId } = require("./companyContext");
const companySetup = require("./companySetup.service");
const clientTypeRepository = require("../repositories/clientType.repository");
const territoryRepository = require("../repositories/territory.repository");
const accountService = require("./account.service");
const { USERS } = require("../../test/helpers/apiHarness");

const CTX = { ipAddress: "10.0.0.1", userAgent: "jest" };
const ROW = {
  id: 4,
  company_id: 2,
  name: "Dr. A",
  is_active: true,
  extra_fields: null,
  client_type_id: 7,
  category_id: 11,
  area_id: 6,
};

beforeEach(() => {
  [accountRepository, clientTypeRepository, territoryRepository].forEach((repo) => {
    Object.values(repo).filter(jest.isMockFunction).forEach((fn) => fn.mockReset());
  });
  assignmentRepository.listByAccountIds.mockResolvedValue([]);
  customFieldsService.validateValues.mockResolvedValue({ ok: true, value: {} });
  requireCompanyId.mockReturnValue(2);
  companySetup.getFeatures.mockResolvedValue({ territory: false });
  clientTypeRepository.findType.mockResolvedValue({ id: 7 });
  clientTypeRepository.findCategory.mockResolvedValue({ id: 11, client_type_id: 7 });
  territoryRepository.findArea.mockResolvedValue({ id: 6 });
  accountRepository.insert.mockResolvedValue(4);
  accountRepository.update.mockResolvedValue(1);
  accountRepository.findById.mockResolvedValue(ROW);
});

describe("account.service client type, category and area on create", () => {
  const BODY = {
    name: "Dr. A", clientTypeId: 7, categoryId: 11, areaId: 6,
  };

  it("saves a valid classification and checks fields of the client's type", async () => {
    // Arrange / Act
    await accountService.create(USERS.admin, BODY, CTX);

    // Assert
    expect(clientTypeRepository.findType).toHaveBeenCalledWith(2, 7);
    expect(clientTypeRepository.findCategory).toHaveBeenCalledWith(2, 11);
    expect(territoryRepository.findArea).toHaveBeenCalledWith(2, 6);
    expect(customFieldsService.validateValues).toHaveBeenCalledWith(
      2,
      "ACCOUNT",
      undefined,
      { existing: undefined, clientTypeId: 7 },
    );
    expect(accountRepository.insert.mock.calls[0][1]).toMatchObject({
      clientTypeId: 7, categoryId: 11, areaId: 6,
    });
    expect(territoryRepository.syncAreaAssignments).not.toHaveBeenCalled();
  });

  it("gives the client to its area's people when territory is on", async () => {
    // Arrange
    companySetup.getFeatures.mockResolvedValue({ territory: true });

    // Act
    await accountService.create(USERS.admin, BODY, CTX);

    // Assert
    expect(territoryRepository.syncAreaAssignments)
      .toHaveBeenCalledWith(2, { accountIds: [4] }, USERS.admin.id);
  });

  it("stores no classification when none is sent", async () => {
    // Arrange / Act
    await accountService.create(USERS.admin, { name: "Dr. A" }, CTX);

    // Assert
    expect(clientTypeRepository.findType).not.toHaveBeenCalled();
    expect(accountRepository.insert.mock.calls[0][1]).toMatchObject({
      clientTypeId: null, categoryId: null, areaId: null,
    });
  });

  it.each([
    ["an unknown client type", () => clientTypeRepository.findType.mockResolvedValue(null),
      "Choose a valid client type."],
    ["an unknown category", () => clientTypeRepository.findCategory.mockResolvedValue(null),
      "Choose a category of this client type."],
    ["a category of another type",
      () => clientTypeRepository.findCategory.mockResolvedValue({ id: 11, client_type_id: 8 }),
      "Choose a category of this client type."],
    ["an unknown area", () => territoryRepository.findArea.mockResolvedValue(null),
      "Choose a valid area."],
  ])("refuses %s with 400", async (_label, arrange, message) => {
    // Arrange
    arrange();

    // Act
    const run = accountService.create(USERS.admin, BODY, CTX);

    // Assert
    await expect(run).rejects.toMatchObject({
      status: 400, errorCode: "VALIDATION_FAILED", message,
    });
    expect(accountRepository.insert).not.toHaveBeenCalled();
  });
});

describe("account.service client type, category and area on update", () => {
  it("keeps the stored classification for keys left out", async () => {
    // Arrange / Act
    await accountService.update(USERS.admin, 4, { name: "Dr. A" }, CTX);

    // Assert
    expect(clientTypeRepository.findType).toHaveBeenCalledWith(2, 7);
    expect(accountRepository.update.mock.calls[0][2]).toMatchObject({
      clientTypeId: 7, categoryId: 11, areaId: 6,
    });
    expect(companySetup.getFeatures).not.toHaveBeenCalled();
  });

  it("re-syncs area people when the area is cleared", async () => {
    // Arrange
    companySetup.getFeatures.mockResolvedValue({ territory: true });

    // Act
    await accountService.update(USERS.admin, 4, { name: "Dr. A", areaId: null }, CTX);

    // Assert
    expect(accountRepository.update.mock.calls[0][2].areaId).toBeNull();
    expect(territoryRepository.findArea).not.toHaveBeenCalled();
    expect(territoryRepository.syncAreaAssignments)
      .toHaveBeenCalledWith(2, { accountIds: [4] }, USERS.admin.id);
  });

  it("treats a missing stored value as none", async () => {
    // Arrange
    accountRepository.findById.mockResolvedValue({
      ...ROW,
      client_type_id: undefined,
      category_id: undefined,
      area_id: undefined,
    });

    // Act
    await accountService.update(USERS.admin, 4, { name: "Dr. A" }, CTX);

    // Assert
    expect(accountRepository.update.mock.calls[0][2]).toMatchObject({
      clientTypeId: null, categoryId: null, areaId: null,
    });
    expect(companySetup.getFeatures).not.toHaveBeenCalled();
  });
});

describe("account.service typeCounts", () => {
  it("adds up the clients per type within the caller's scope", async () => {
    // Arrange
    accountRepository.typeCounts.mockResolvedValue([
      { client_type_id: 7, total: 5 },
      { client_type_id: null, total: 2 },
    ]);

    // Act
    const counts = await accountService.typeCounts(USERS.employee, {});

    // Assert
    expect(counts).toEqual({
      total: 7,
      byType: [{ clientTypeId: 7, total: 5 }, { clientTypeId: null, total: 2 }],
    });
    expect(accountRepository.typeCounts).toHaveBeenCalledWith({
      user: USERS.employee, companyId: null, assignedUserId: USERS.employee.id,
    }, {});
  });

  it("refuses another company for a non-super-admin", async () => {
    // Arrange / Act
    const run = accountService.typeCounts(USERS.manager, { companyId: 3 });

    // Assert
    await expect(run).rejects.toMatchObject({ status: 403 });
    expect(accountRepository.typeCounts).not.toHaveBeenCalled();
  });
});
