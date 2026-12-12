const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const setupService = require("../../src/services/companySetup.service");
const clientTypeService = require("../../src/services/clientType.service");
const territory = require("../../src/services/territory.service");
const clientImport = require("../../src/services/clientImport.service");
const accountService = require("../../src/services/account.service");
const visitPlanRepository = require("../../src/repositories/visitPlan.repository");
const { USERS } = require("../helpers/apiHarness");

const CTX = Object.freeze({
  companyId: 2, userId: 10, ip: "10.0.0.9", userAgent: "import-test",
});

let db;
let doctor;
let chemist;

beforeAll(async () => {
  db = await useTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

beforeEach(async () => {
  await seedBasics();
  await setupService.applyIndustry(CTX, { industry: "PHARMA" });
  [doctor, chemist] = await clientTypeService.list(2);
});

describe("client import against PostgreSQL", () => {
  it("creates missing HQs and areas once, then imports a batch with per-row problems", async () => {
    // Arrange
    const areas = await clientImport.createAreas(CTX, [
      { name: "Ozar", branchName: "Nashik 1" },
      { name: "ozar ", branchName: "nashik 1" },
      { name: "Sakri", branchName: "Dhule" },
    ]);
    const vip = doctor.categories.find((c) => c.name === "VIP");
    const rows = [
      {
        row: 2,
        name: "Dr. Shinde",
        clientTypeId: doctor.id,
        categoryId: vip.id,
        areaId: areas[0].id,
        extraFields: { speciality: "ENT", date_of_birth: "07-14" },
      },
      {
        row: 3,
        name: "Dr. Shinde",
        clientTypeId: doctor.id,
        areaId: areas[0].id,
        extraFields: { speciality: "ENT" },
      },
      {
        row: 4, name: "Dr. Kale", clientTypeId: doctor.id, extraFields: {},
      },
      {
        row: 5,
        name: "Om Medical",
        clientTypeId: chemist.id,
        categoryId: vip.id,
        extraFields: {},
      },
      {
        row: 6,
        name: "Sai Medical",
        clientTypeId: chemist.id,
        areaId: areas[2].id,
        email: "bad",
        extraFields: {},
      },
      {
        row: 7,
        name: "Shree Medical",
        clientTypeId: chemist.id,
        areaId: areas[2].id,
        extraFields: { gst_no: "27AB" },
      },
    ];

    // Act
    const result = await clientImport.importBatch(CTX, rows);
    const again = await clientImport.importBatch(CTX, rows.slice(0, 1));

    // Assert
    expect(areas.map((a) => a.id)).toEqual([areas[0].id, areas[0].id, areas[2].id]);
    expect((await territory.listBranches(2)).map((b) => b.name)).toEqual(["Dhule", "Nashik 1"]);
    expect(result.imported).toBe(2);
    expect(result.skipped).toEqual([
      { row: 3, problem: "Already in WorKiya." },
      { row: 4, problem: "Speciality is required." },
      { row: 5, problem: "Category does not belong to this client type." },
      { row: 6, problem: "Email is not valid." },
    ]);
    expect(again).toEqual({ imported: 0, skipped: [{ row: 2, problem: "Already in WorKiya." }] });
  });

  it("assigns imported clients to the area's people and plans visits by category", async () => {
    // Arrange
    await setupService.saveFeatures(CTX, { territory: true });
    const hq = await territory.createBranch(CTX, { name: "Nashik 1" });
    const { area } = await territory.createArea(CTX, {
      branchId: hq.id, name: "Ozar", userIds: [30],
    });
    const core = doctor.categories.find((c) => c.name === "Core");

    // Act
    await clientImport.importBatch(CTX, [{
      row: 2,
      name: "Dr. Patil",
      clientTypeId: doctor.id,
      categoryId: core.id,
      areaId: area.id,
      extraFields: { speciality: "ENT" },
    }]);
    const needs = await visitPlanRepository.coverageNeeds(db, {
      companyId: 2, timeZone: "Asia/Kolkata", start: "2027-01-01", end: "2027-01-31",
    });
    const page = await accountService.list(USERS.employee, {
      page: 1, pageSize: 15, clientTypeId: doctor.id, branchId: hq.id, location: "untagged",
    });

    // Assert
    expect(needs).toEqual([expect.objectContaining({ user_id: 30, visits_per_month: 2 })]);
    expect(page.total).toBe(1);
    expect(page.items[0]).toMatchObject({
      categoryName: "Core", areaName: "Ozar", branchName: "Nashik 1", clientTypeId: doctor.id,
    });
  });
});
