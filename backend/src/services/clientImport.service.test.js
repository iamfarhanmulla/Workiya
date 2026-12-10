jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/clientImport.repository");
jest.mock("../repositories/clientType.repository");
jest.mock("../repositories/territory.repository");
jest.mock("../repositories/customField.repository");
jest.mock("./companySetup.service");
jest.mock("./audit.service");

const db = require("../config/db");
const clientImportRepository = require("../repositories/clientImport.repository");
const clientTypeRepository = require("../repositories/clientType.repository");
const territoryRepository = require("../repositories/territory.repository");
const customFieldRepository = require("../repositories/customField.repository");
const { getFeatures } = require("./companySetup.service");
const auditService = require("./audit.service");
const service = require("./clientImport.service");

const CTX = {
  companyId: 2, userId: 10, ip: "10.0.0.1", userAgent: "jest",
};

const SPECIALITY = {
  field_key: "speciality",
  label: "Speciality",
  data_type: "SELECT",
  is_required: true,
  options_json: ["Cardio", "Neuro"],
  client_type_ids: [7],
};

const DOCTOR = {
  clientTypeId: 7, areaId: 6, extraFields: { speciality: "Cardio" },
};

beforeEach(() => {
  db.reset();
  [clientImportRepository, clientTypeRepository, territoryRepository, customFieldRepository]
    .forEach((repo) => Object.values(repo).forEach((fn) => fn.mockReset()));
  getFeatures.mockResolvedValue({ territory: false });
  clientTypeRepository.listTypes.mockResolvedValue([{ id: 7 }]);
  clientTypeRepository.listCategories.mockResolvedValue([{ id: 11, client_type_id: 7 }]);
  territoryRepository.listAreas.mockResolvedValue([{ id: 6 }]);
  customFieldRepository.list.mockResolvedValue([SPECIALITY]);
  clientImportRepository.existingKeys.mockResolvedValue(new Set(["7|dr. old|6"]));
  clientImportRepository.insertMany.mockImplementation(async (_c, records) => records
    .map((_r, i) => 100 + i));
});

describe("clientImport.service importBatch", () => {
  it("saves good rows and reports the first problem of every other row", async () => {
    // Arrange
    const rows = [
      {
        row: 2,
        name: " Dr. A ",
        ...DOCTOR,
        categoryId: 11,
        phoneNumber: "",
        email: "a@x.test",
        latitude: 19.1,
      },
      { row: 3, name: "  " },
      { row: 4, name: "B", clientTypeId: 99 },
      {
        row: 5, name: "C", clientTypeId: 7, categoryId: 12,
      },
      { row: 6, name: "D", areaId: 99 },
      { row: 7, name: "E", email: "not-an-email" },
      {
        row: 8, name: "F", clientTypeId: 7, extraFields: {},
      },
      { row: 9, name: "Dr. Old", ...DOCTOR },
      { row: 10, name: "dr. a", ...DOCTOR },
      { row: 11, name: "G" },
    ];

    // Act
    const result = await service.importBatch(CTX, rows);

    // Assert
    expect(result).toEqual({
      imported: 2,
      skipped: [
        { row: 3, problem: "Name is missing." },
        { row: 4, problem: "Unknown client type." },
        { row: 5, problem: "Category does not belong to this client type." },
        { row: 6, problem: "Unknown area." },
        { row: 7, problem: "Email is not valid." },
        { row: 8, problem: "Speciality is required." },
        { row: 9, problem: "Already in WorKiya." },
        { row: 10, problem: "Already in WorKiya." },
      ],
    });
    expect(clientImportRepository.existingKeys).toHaveBeenCalledWith(
      2,
      ["dr. a", "b", "c", "d", "e", "f", "dr. old", "g"],
    );
    const [companyId, records, userId] = clientImportRepository.insertMany.mock.calls[0];
    expect([companyId, userId]).toEqual([2, 10]);
    expect(records).toEqual([
      {
        name: "Dr. A",
        phone_number: null,
        email: "a@x.test",
        address: null,
        city: null,
        state: null,
        latitude: 19.1,
        longitude: null,
        notes: null,
        extra_fields: { speciality: "Cardio" },
        client_type_id: 7,
        category_id: 11,
        area_id: 6,
      },
      expect.objectContaining({
        name: "G", extra_fields: null, client_type_id: null, area_id: null,
      }),
    ]);
    expect(territoryRepository.syncAreaAssignments).not.toHaveBeenCalled();
    expect(db.transactionLog()).toEqual(["BEGIN", "COMMIT"]);
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "CLIENTS_IMPORTED",
      entityType: "Account",
      entityId: 2,
      newValue: { imported: 2, skipped: 8 },
    }));
  });

  it("loads the reference data once for the company's ACCOUNT fields", async () => {
    // Arrange / Act
    await service.importBatch(CTX, [{ row: 2, name: "A" }]);

    // Assert
    expect(customFieldRepository.list).toHaveBeenCalledWith(2, { entityType: "ACCOUNT" });
    expect(territoryRepository.listAreas).toHaveBeenCalledWith(2);
  });

  it("assigns imported clients to their area's people when territory is on", async () => {
    // Arrange
    getFeatures.mockResolvedValue({ territory: true });

    // Act
    await service.importBatch(CTX, [{ row: 2, name: "Dr. A", ...DOCTOR }]);

    // Assert
    expect(territoryRepository.syncAreaAssignments)
      .toHaveBeenCalledWith(2, { accountIds: [100] }, 10, expect.anything());
  });

  it("syncs nothing when no row could be imported", async () => {
    // Arrange
    getFeatures.mockResolvedValue({ territory: true });

    // Act
    const result = await service.importBatch(CTX, [{ row: 2, name: "" }]);

    // Assert
    expect(result.imported).toBe(0);
    expect(clientImportRepository.existingKeys).toHaveBeenCalledWith(2, []);
    expect(territoryRepository.syncAreaAssignments).not.toHaveBeenCalled();
  });
});

describe("clientImport.service problemOf", () => {
  const REF = {
    typeIds: new Set([7]),
    categoryType: new Map([[11, 7]]),
    areaIds: new Set([6]),
  };

  it.each([
    [{ name: null }, "Name is missing."],
    [{ name: "A", categoryId: 11 }, "Category does not belong to this client type."],
    [{ name: "A", clientTypeId: 7, categoryId: 11 }, null],
  ])("checks %p", (row, problem) => {
    // Arrange / Act
    const result = service.problemOf(row, REF);

    // Assert
    expect(result).toBe(problem);
  });
});

describe("clientImport.service createAreas", () => {
  beforeEach(() => {
    territoryRepository.listBranches.mockResolvedValue([{ id: 3, name: "Nashik 1" }]);
    territoryRepository.listAreas.mockResolvedValue([{ id: 6, branch_id: 3, name: "Ozar" }]);
    territoryRepository.insertBranch.mockResolvedValue(4);
    territoryRepository.insertArea
      .mockResolvedValueOnce(20)
      .mockResolvedValueOnce(21)
      .mockResolvedValueOnce(22);
  });

  it("creates each missing HQ and area once and returns every area's id", async () => {
    // Arrange
    const areas = [
      { name: "ozar ", branchName: " nashik 1" },
      { name: "Sinnar", branchName: "Nashik 1" },
      { name: "Panchavati", branchName: "Nashik 2 " },
      { name: "Satpur", branchName: "nashik 2" },
      { name: "SATPUR", branchName: "Nashik 2" },
    ];

    // Act
    const result = await service.createAreas(CTX, areas);

    // Assert
    expect(result.map((a) => a.id)).toEqual([6, 20, 21, 22, 22]);
    expect(result[0]).toEqual({ name: "ozar ", branchName: " nashik 1", id: 6 });
    expect(territoryRepository.listAreas).toHaveBeenCalledWith(2, {}, expect.anything());
    expect(territoryRepository.insertBranch).toHaveBeenCalledTimes(1);
    expect(territoryRepository.insertBranch)
      .toHaveBeenCalledWith(2, { name: "Nashik 2" }, 10, expect.anything());
    expect(territoryRepository.insertArea).toHaveBeenNthCalledWith(
      2,
      2,
      { branchId: 4, name: "Panchavati", areaType: "LOCAL" },
      10,
      expect.anything(),
    );
    expect(db.transactionLog()).toEqual(["BEGIN", "COMMIT"]);
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "AREA_CREATED", newValue: { imported: 5 },
    }));
  });

  it("returns 409 when the file names the same area twice", async () => {
    // Arrange
    territoryRepository.insertArea.mockReset();
    territoryRepository.insertArea.mockRejectedValue(
      Object.assign(new Error("duplicate"), { code: "23505" }),
    );

    // Act
    const run = service.createAreas(CTX, [{ name: "New", branchName: "Nashik 1" }]);

    // Assert
    await expect(run).rejects.toMatchObject({
      status: 409, errorCode: "CONFLICT", message: "The file names the same area twice.",
    });
    expect(db.transactionLog()).toEqual(["BEGIN", "ROLLBACK"]);
    expect(auditService.log).not.toHaveBeenCalled();
  });

  it("rethrows other errors", async () => {
    // Arrange
    territoryRepository.listBranches.mockRejectedValue(new Error("db down"));

    // Act / Assert
    await expect(service.createAreas(CTX, [{ name: "A", branchName: "B" }]))
      .rejects.toThrow("db down");
  });
});
