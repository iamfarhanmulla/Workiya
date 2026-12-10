jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/companySetup.repository");
jest.mock("../repositories/designation.repository");
jest.mock("../repositories/clientType.repository");
jest.mock("../repositories/customField.repository");
jest.mock("../repositories/terminology.repository");
jest.mock("../repositories/territory.repository");
jest.mock("./audit.service");

const db = require("../config/db");
const companySetupRepository = require("../repositories/companySetup.repository");
const designationRepository = require("../repositories/designation.repository");
const clientTypeRepository = require("../repositories/clientType.repository");
const customFieldRepository = require("../repositories/customField.repository");
const terminologyRepository = require("../repositories/terminology.repository");
const territoryRepository = require("../repositories/territory.repository");
const auditService = require("./audit.service");
const service = require("./companySetup.service");
const { INDUSTRY_TEMPLATES } = require("../constants/industryTemplates");

const CTX = {
  companyId: 2, userId: 10, ip: "10.0.0.1", userAgent: "jest",
};

function setupRow(overrides = {}) {
  return {
    industry: null,
    feature_territory: false,
    feature_team_levels: false,
    feature_categories: false,
    ...overrides,
  };
}

const REPOSITORIES = [
  companySetupRepository, designationRepository, clientTypeRepository, customFieldRepository,
  terminologyRepository, territoryRepository,
];

beforeEach(() => {
  db.reset();
  REPOSITORIES.forEach((repo) => Object.values(repo).forEach((fn) => fn.mockReset()));
  designationRepository.list.mockResolvedValue([]);
  clientTypeRepository.listTypes.mockResolvedValue([]);
  clientTypeRepository.listCategories.mockResolvedValue([]);
  customFieldRepository.list.mockResolvedValue([]);
  companySetupRepository.typeUntypedAccounts.mockResolvedValue(0);
});

describe("companySetup.service reads", () => {
  it("returns the stored setup with every industry to choose from", async () => {
    // Arrange
    companySetupRepository.find.mockResolvedValue(setupRow({
      industry: "PHARMA", feature_territory: true, feature_categories: 1,
    }));

    // Act
    const setup = await service.getSetup(2);

    // Assert
    expect(companySetupRepository.find).toHaveBeenCalledWith(2, db);
    expect(setup.industry).toBe("PHARMA");
    expect(setup.features).toEqual({ territory: true, teamLevels: false, categories: true });
    expect(setup.industries.map((i) => i.code)).toEqual(Object.keys(INDUSTRY_TEMPLATES));
  });

  it("previews what each industry would set up", () => {
    // Arrange / Act
    const pharma = service.industryChoices().find((i) => i.code === "PHARMA");

    // Assert
    expect(pharma.designations).toEqual(["Sr. RSM", "RSM", "Sr. ASM", "ASM", "TBE", "TBM"]);
    const [doctor, chemist] = pharma.clientTypes;
    expect(doctor).toMatchObject({ singular: "Doctor", plural: "Doctors" });
    expect(doctor.categories[0]).toEqual({ name: "VIP", visitsPerMonth: 3 });
    expect(doctor.fields).toContain("Speciality");
    expect(doctor.fields).not.toContain("GST number");
    expect(chemist.fields).toEqual(["Drug licence no.", "GST number", "Owner name"]);
  });

  it("reads the features of a company on the caller's transaction", async () => {
    // Arrange
    const tx = { query: jest.fn() };
    companySetupRepository.find.mockResolvedValue(setupRow({ feature_team_levels: true }));

    // Act
    const features = await service.getFeatures(2, tx);

    // Assert
    expect(features).toEqual({ territory: false, teamLevels: true, categories: false });
    expect(companySetupRepository.find).toHaveBeenCalledWith(2, tx);
  });

  it("returns 404 for an unknown company", async () => {
    // Arrange
    companySetupRepository.find.mockResolvedValue(null);

    // Act / Assert
    await expect(service.getSetup(99)).rejects.toMatchObject({
      status: 404, errorCode: "NOT_FOUND",
    });
  });
});

describe("companySetup.service applyIndustry", () => {
  it("adds only what is missing from the Pharma template in one transaction", async () => {
    // Arrange
    companySetupRepository.find.mockResolvedValue(setupRow());
    designationRepository.list.mockResolvedValue([{ name: " tbe " }]);
    clientTypeRepository.listTypes.mockResolvedValue([{ id: 7, code: "DOCTOR" }]);
    clientTypeRepository.listCategories.mockResolvedValue([
      { client_type_id: 7, name: "vip" },
      { client_type_id: 99, name: "A" },
    ]);
    clientTypeRepository.insertType.mockResolvedValueOnce(8).mockResolvedValueOnce(9);
    customFieldRepository.list.mockResolvedValue([{ field_key: "speciality" }]);
    companySetupRepository.typeUntypedAccounts.mockResolvedValue(3);
    companySetupRepository.save.mockResolvedValue(setupRow({
      industry: "PHARMA", feature_territory: true, feature_team_levels: true,
    }));

    // Act
    const result = await service.applyIndustry(CTX, {
      industry: "PHARMA", features: { categories: false },
    });

    // Assert
    expect(result.added).toEqual({
      designations: 5, clientTypes: 2, fields: 7, typedClients: 3,
    });
    expect(result.setup).toEqual({
      industry: "PHARMA",
      features: { territory: true, teamLevels: true, categories: false },
    });
    expect(designationRepository.insert).not.toHaveBeenCalledWith(
      2,
      expect.objectContaining({ name: "TBE" }),
      10,
      expect.anything(),
    );
    expect(designationRepository.insert.mock.calls[0].slice(0, 3))
      .toEqual([2, { name: "Sr. RSM", accessRole: "MANAGER" }, 10]);
    // Doctor keeps VIP (5 new), Chemist 3, Stockist 2.
    expect(clientTypeRepository.insertCategory).toHaveBeenCalledTimes(10);
    expect(clientTypeRepository.insertCategory.mock.calls[0].slice(0, 4))
      .toEqual([2, 7, { name: "Super Core", visitsPerMonth: 3, color: "amber" }, 10]);
    const fields = customFieldRepository.insert.mock.calls.map((call) => call[1]);
    expect(fields[0]).toMatchObject({
      fieldKey: "qualification",
      sortOrder: 10,
      isRequired: false,
      options: null,
      clientTypeIds: [7],
    });
    expect(fields.find((f) => f.fieldKey === "gst_no").clientTypeIds).toEqual([8, 9]);
    expect(terminologyRepository.upsertLabels).toHaveBeenCalledWith(
      2,
      INDUSTRY_TEMPLATES.PHARMA.terms,
      10,
      expect.anything(),
    );
    expect(companySetupRepository.typeUntypedAccounts)
      .toHaveBeenCalledWith(2, 7, 10, expect.anything());
    expect(companySetupRepository.save.mock.calls[0][1]).toEqual({
      industry: "PHARMA",
      features: { territory: true, teamLevels: true, categories: false },
    });
    expect(territoryRepository.syncAreaAssignments)
      .toHaveBeenCalledWith(2, {}, 10, expect.anything());
    expect(db.transactionLog()).toEqual(["BEGIN", "COMMIT"]);
  });

  it("audits the setup before and the summary after", async () => {
    // Arrange
    companySetupRepository.find.mockResolvedValue(setupRow({ industry: "FMCG" }));
    companySetupRepository.save.mockResolvedValue(setupRow({ industry: "GENERAL" }));

    // Act
    const result = await service.applyIndustry(CTX, { industry: "GENERAL" });

    // Assert
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "COMPANY_SETUP_APPLIED",
      entityType: "CompanySetup",
      entityId: 2,
      companyId: 2,
      performedBy: 10,
      oldValue: { industry: "FMCG", features: expect.any(Object) },
      newValue: result,
      ipAddress: "10.0.0.1",
    }));
  });

  it("types no clients and syncs nothing for a template without client types", async () => {
    // Arrange
    companySetupRepository.find.mockResolvedValue(setupRow());
    companySetupRepository.save.mockResolvedValue(setupRow({ industry: "GENERAL" }));

    // Act
    const result = await service.applyIndustry(CTX, { industry: "GENERAL" });

    // Assert
    expect(result.added).toEqual({
      designations: 0, clientTypes: 0, fields: 0, typedClients: 0,
    });
    expect(companySetupRepository.typeUntypedAccounts).not.toHaveBeenCalled();
    expect(territoryRepository.syncAreaAssignments).not.toHaveBeenCalled();
    expect(companySetupRepository.save.mock.calls[0][1].features)
      .toEqual({ territory: false, teamLevels: false, categories: false });
  });

  it("rolls back and audits nothing when a step fails", async () => {
    // Arrange
    companySetupRepository.find.mockResolvedValue(setupRow());
    designationRepository.insert.mockRejectedValue(new Error("db down"));

    // Act
    const run = service.applyIndustry(CTX, { industry: "PHARMA" });

    // Assert
    await expect(run).rejects.toThrow("db down");
    expect(db.transactionLog()).toEqual(["BEGIN", "ROLLBACK"]);
    expect(companySetupRepository.save).not.toHaveBeenCalled();
    expect(auditService.log).not.toHaveBeenCalled();
  });
});

describe("companySetup.service saveFeatures", () => {
  it("syncs area assignments when territory is switched on", async () => {
    // Arrange
    companySetupRepository.find.mockResolvedValue(setupRow());
    companySetupRepository.save.mockResolvedValue(setupRow({ feature_territory: true }));

    // Act
    const after = await service.saveFeatures(CTX, { territory: true });

    // Assert
    expect(after.features.territory).toBe(true);
    expect(companySetupRepository.save)
      .toHaveBeenCalledWith(2, { features: { territory: true } }, 10, expect.anything());
    expect(territoryRepository.syncAreaAssignments)
      .toHaveBeenCalledWith(2, {}, 10, expect.anything());
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "COMPANY_FEATURES_CHANGED",
      oldValue: expect.objectContaining({
        features: expect.objectContaining({ territory: false }),
      }),
      newValue: after,
    }));
  });

  it.each([
    ["already on", setupRow({ feature_territory: true }), setupRow({ feature_territory: true })],
    ["staying off", setupRow(), setupRow({ feature_categories: true })],
  ])("does not sync when territory is %s", async (_label, before, saved) => {
    // Arrange
    companySetupRepository.find.mockResolvedValue(before);
    companySetupRepository.save.mockResolvedValue(saved);

    // Act
    await service.saveFeatures(CTX, { categories: true });

    // Assert
    expect(territoryRepository.syncAreaAssignments).not.toHaveBeenCalled();
    expect(db.transactionLog()).toEqual(["BEGIN", "COMMIT"]);
  });
});
