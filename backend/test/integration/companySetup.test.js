const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const setupService = require("../../src/services/companySetup.service");
const designationService = require("../../src/services/designation.service");
const clientTypeService = require("../../src/services/clientType.service");
const settingsService = require("../../src/services/settings.service");
const customFields = require("../../src/services/customFields.service");

const CTX = Object.freeze({
  companyId: 2, userId: 10, ip: "10.0.0.9", userAgent: "setup-test",
});

let db;

beforeAll(async () => {
  db = await useTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

beforeEach(async () => {
  await seedBasics();
});

describe("company setup against PostgreSQL", () => {
  it("applies the Pharma template once, and again without duplicates", async () => {
    // Arrange
    await db.query("INSERT INTO accounts (company_id, name) VALUES (2, 'Old client')");

    // Act
    const first = await setupService.applyIndustry(CTX, { industry: "PHARMA" });
    const second = await setupService.applyIndustry(CTX, {
      industry: "PHARMA", features: { territory: false },
    });

    // Assert
    expect(first.added).toEqual({
      designations: 6, clientTypes: 3, fields: 8, typedClients: 1,
    });
    expect(second.added).toEqual({
      designations: 0, clientTypes: 0, fields: 0, typedClients: 0,
    });
    expect(second.setup).toEqual({
      industry: "PHARMA",
      features: { territory: false, teamLevels: true, categories: true },
    });
    const types = await clientTypeService.list(2);
    expect(types.map((t) => [t.singular, t.clientCount, t.categories.length]))
      .toEqual([["Doctor", 1, 6], ["Chemist", 0, 3], ["Stockist", 0, 2]]);
    const labels = await settingsService.getTerminology(2);
    expect(labels["branch.singular"]).toBe("HQ");
    expect((await designationService.list(2)).map((d) => d.name))
      .toEqual(["Sr. RSM", "RSM", "Sr. ASM", "ASM", "TBE", "TBM"]);
  });

  it("checks custom field values only against the client's own type", async () => {
    // Arrange
    await setupService.applyIndustry(CTX, { industry: "PHARMA" });
    const [doctor, chemist] = await clientTypeService.list(2);

    // Act
    const asDoctor = await customFields.validateValues(2, "ACCOUNT", {
      speciality: "ENT", date_of_birth: "07-14", gst_no: "ignored",
    }, { clientTypeId: doctor.id });
    const asChemist = await customFields.validateValues(2, "ACCOUNT", { gst_no: "27AB" }, {
      clientTypeId: chemist.id,
    });
    const missingSpeciality = await customFields.validateValues(2, "ACCOUNT", {}, {
      clientTypeId: doctor.id,
    });
    const badBirthday = await customFields.validateValues(2, "ACCOUNT", {
      speciality: "ENT", date_of_birth: "02-30",
    }, { clientTypeId: doctor.id });

    // Assert
    expect(asDoctor).toEqual({
      ok: true, value: { speciality: "ENT", date_of_birth: "07-14" },
    });
    expect(asChemist).toEqual({ ok: true, value: { gst_no: "27AB" } });
    expect(missingSpeciality).toEqual({ ok: false, message: "Speciality is required." });
    expect(badBirthday.ok).toBe(false);
  });

  it("keeps designations ordered and refuses to delete one in use", async () => {
    // Arrange
    const top = await designationService.create(CTX, { name: "Head", accessRole: "MANAGER" });
    const rep = await designationService.create(CTX, { name: "Rep", accessRole: "EMPLOYEE" });
    await db.query("UPDATE users SET designation_id = @id WHERE id = 30", { id: rep.id });

    // Act
    const reordered = await designationService.reorder(CTX, [rep.id, top.id]);

    // Assert
    expect(reordered.map((d) => [d.name, d.level])).toEqual([["Rep", 1], ["Head", 2]]);
    await expect(designationService.remove(CTX, rep.id)).rejects.toMatchObject({ status: 409 });
    await expect(designationService.create(CTX, { name: "head", accessRole: "MANAGER" }))
      .rejects.toMatchObject({ status: 409 });
  });

  it("adds, renames and removes client types and categories", async () => {
    // Arrange
    const type = await clientTypeService.createType(CTX, {
      singular: "Medical store", plural: "Medical stores", icon: "storefront",
    });

    // Act
    const category = await clientTypeService.createCategory(CTX, type.id, {
      name: "Gold", visitsPerMonth: 4, color: "amber",
    });
    const renamed = await clientTypeService.updateType(CTX, type.id, {
      singular: "Pharmacy", plural: "Pharmacies", icon: null,
    });
    await clientTypeService.removeCategory(CTX, category.id);
    await clientTypeService.removeType(CTX, type.id);

    // Assert
    expect(type.code).toBe("MEDICAL_STORE");
    expect(category).toMatchObject({ name: "Gold", visitsPerMonth: 4, color: "amber" });
    expect(renamed).toMatchObject({ code: "MEDICAL_STORE", singular: "Pharmacy", icon: null });
    expect(await clientTypeService.list(2)).toEqual([]);
  });
});
