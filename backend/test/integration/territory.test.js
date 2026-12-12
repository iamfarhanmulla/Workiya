const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const setupService = require("../../src/services/companySetup.service");
const territory = require("../../src/services/territory.service");

const CTX = Object.freeze({
  companyId: 2, userId: 10, ip: "10.0.0.9", userAgent: "territory-test",
});

let db;

async function assignments() {
  const { rows } = await db.query(
    `SELECT account_id, user_id, source FROM account_assignments
     WHERE company_id = 2 AND NOT is_deleted ORDER BY account_id, user_id`,
  );
  return rows.map((r) => [r.account_id, r.user_id, r.source]);
}

async function addClient(name, areaId) {
  const { rows } = await db.query(
    "INSERT INTO accounts (company_id, name, area_id) VALUES (2, @name, @areaId) RETURNING id",
    { name, areaId },
  );
  return rows[0].id;
}

beforeAll(async () => {
  db = await useTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

beforeEach(async () => {
  await seedBasics();
});

describe("territory against PostgreSQL", () => {
  it("gives an area's people its clients only while territory is on", async () => {
    // Arrange
    const hq = await territory.createBranch(CTX, { name: "Nashik 1", state: "Maharashtra" });
    const { area } = await territory.createArea(CTX, {
      branchId: hq.id, name: "Ozar", areaType: "DAY_TRIP", distanceKm: 20, userIds: [30],
    });
    const clientA = await addClient("Dr. A", area.id);
    const clientB = await addClient("Dr. B", area.id);
    const before = await assignments();

    // Act
    await setupService.saveFeatures(CTX, { territory: true });
    const afterOn = await assignments();
    await territory.updateArea(CTX, area.id, {
      branchId: hq.id, name: "Ozar", areaType: "DAY_TRIP", userIds: [20],
    });
    const afterSwap = await assignments();

    // Assert
    expect(before).toEqual([]);
    expect(afterOn).toEqual([[clientA, 30, "AREA"], [clientB, 30, "AREA"]]);
    expect(afterSwap).toEqual([[clientA, 20, "AREA"], [clientB, 20, "AREA"]]);
  });

  it("never removes a hand-made assignment", async () => {
    // Arrange
    await setupService.saveFeatures(CTX, { territory: true });
    const hq = await territory.createBranch(CTX, { name: "Dhule" });
    const { area } = await territory.createArea(CTX, {
      branchId: hq.id, name: "Sakri", userIds: [30],
    });
    const client = await addClient("Shop", area.id);
    await db.query(
      `INSERT INTO account_assignments (company_id, account_id, user_id, source)
       VALUES (2, @client, 20, 'MANUAL')`,
      { client },
    );

    // Act
    await territory.updateArea(CTX, area.id, { branchId: hq.id, name: "Sakri", userIds: [] });

    // Assert
    expect(await assignments()).toEqual([[client, 20, "MANUAL"]]);
  });

  it("counts areas by type and refuses to delete what is in use", async () => {
    // Arrange
    const hq = await territory.createBranch(CTX, { name: "Jalgaon" });
    const { area } = await territory.createArea(CTX, { branchId: hq.id, name: "Bhadgaon" });
    await territory.createArea(CTX, { branchId: hq.id, name: "Pachora", areaType: "OVERNIGHT" });
    await addClient("Dr. C", area.id);

    // Act
    const summary = await territory.summary(2);
    const branches = await territory.listBranches(2);

    // Assert
    expect(summary).toEqual({
      branches: 1,
      areas: 2,
      areasByType: { LOCAL: 1, DAY_TRIP: 0, OVERNIGHT: 1 },
      areasWithoutPeople: 2,
      clients: 1,
      clientsPlaced: 1,
    });
    expect(branches[0]).toMatchObject({ name: "Jalgaon", areaCount: 2, clientCount: 1 });
    await expect(territory.removeArea(CTX, area.id)).rejects.toMatchObject({ status: 409 });
    await expect(territory.removeBranch(CTX, hq.id)).rejects.toMatchObject({ status: 409 });
    await expect(territory.createArea(CTX, { branchId: hq.id, name: "pachora" }))
      .rejects.toMatchObject({ status: 409 });
    await expect(territory.createArea(CTX, { branchId: hq.id, name: "Erandol", userIds: [40] }))
      .rejects.toMatchObject({ status: 400 });
  });
});
