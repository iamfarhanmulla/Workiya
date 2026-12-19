/* eslint-disable @stylistic/max-len -- readable one-line queries and test names */
const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const { writeCompany } = require("../../scripts/seed-demo-data");
const { loadCompany, loadTaken } = require("../../scripts/demo/load");
const { buildDemoPlan } = require("../../scripts/demo/plan");
const { removeDemoData } = require("../../scripts/demo/remove");
const queue = require("../../src/services/clientChangeQueue.service");

const HASH = { passwordHash: "x", passwordSalt: "", passwordIterations: 0 };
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

async function counts() {
  const { rows } = await db.query(`SELECT
    (SELECT count(*)::int FROM client_change_requests WHERE company_id = 2 AND status = 'PENDING') AS waiting,
    (SELECT count(*)::int FROM client_change_requests WHERE company_id = 2 AND status <> 'PENDING') AS decided,
    (SELECT count(*)::int FROM client_change_requests WHERE company_id = 2 AND duplicate_hint IS NOT NULL) AS hinted,
    (SELECT count(*)::int FROM accounts WHERE company_id = 2 AND list_status = 'PENDING') AS pending_clients,
    (SELECT count(*)::int FROM activities WHERE company_id = 2 AND source = 'FIELD') AS field_visits,
    (SELECT count(*)::int FROM client_change_requests WHERE company_id = 2 AND request_type = 'LOCATION') AS locations,
    (SELECT count(*)::int FROM client_change_requests WHERE company_id = 2 AND request_type = 'LOCATION' AND activity_id IS NULL) AS locations_without_visit,
    (SELECT count(*)::int FROM accounts WHERE company_id = 2 AND list_status = 'LISTED' AND latitude IS NULL) AS untagged`);
  return rows[0];
}

describe("demo client changes against PostgreSQL", () => {
  it("writes waiting and decided requests (client locations too) with waiting and untagged clients, and --remove leaves none behind", async () => {
    // Arrange
    await db.query("UPDATE companies SET feature_territory = true WHERE id = 2");
    const company = await loadCompany(db, 2);
    const plan = buildDemoPlan({
      companyId: 2,
      companyKey: company.key,
      industry: "PHARMA",
      features: { categories: true },
      today: company.today,
      nowMinutes: company.now_minutes,
      taken: await loadTaken(db, 2),
    });
    const { requests } = plan.clientChanges;
    const locations = plan.clientLocations;

    // Act
    const written = await db.withTransaction((tx) => writeCompany(tx, {
      company, plan, hashes: { login: HASH, locked: HASH },
    }));
    const after = await counts();
    const admin = await queue.list({ id: 10, companyId: 2, roleCode: "ADMIN" }, { status: "PENDING", page: 1, pageSize: 15 });
    const removed = await db.withTransaction((tx) => removeDemoData(tx, 2));
    const left = await counts();

    // Assert
    expect(written.clientChanges.requests).toBe(requests.length);
    expect(written.clientLocations).toEqual({ requests: locations.requests.length, untagged: locations.untaggedKeys.length });
    expect(after.waiting).toBe(22);
    expect(after.decided).toBe(requests.length + locations.requests.length - 22);
    expect(after.locations).toBe(locations.requests.length);
    expect(after.locations_without_visit).toBe(0);
    expect(after.untagged).toBe(locations.untaggedKeys.length);
    expect(after.hinted).toBe(2);
    expect(after.pending_clients).toBe(8);
    expect(after.field_visits).toBe(written.clientChanges.visits);
    expect(admin.kpis).toMatchObject({
      waiting: 22,
      possibleDuplicates: 2,
      waitingByType: {
        NEW: 8, EDIT: 3, REMOVE: 3, LOCATION: 8,
      },
    });
    expect(admin.locationKpis).toMatchObject({ waiting: 8, waitingByKind: { FIRST: 6, MOVE: 2 } });
    expect(admin.locationKpis.needsLook).toBeGreaterThanOrEqual(2);
    expect(admin.kpis.doneThisMonth.approved).toBeGreaterThan(admin.kpis.doneThisMonth.rejected);
    expect(removed.clientChanges).toBe(requests.length + locations.requests.length);
    expect(left).toEqual({
      waiting: 0, decided: 0, hinted: 0, pending_clients: 0, field_visits: 0, locations: 0, locations_without_visit: 0, untagged: 0,
    });
  });
});
