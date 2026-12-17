/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const { writeCompany } = require("../../scripts/seed-demo-data");
const { loadCompany, loadTaken } = require("../../scripts/demo/load");
const { buildDemoPlan } = require("../../scripts/demo/plan");
const { removeDemoData } = require("../../scripts/demo/remove");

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

describe("demo daily reports against PostgreSQL", () => {
  it("writes the demo work days with companions and areas, and --remove deletes them", async () => {
    // Arrange
    await db.query("UPDATE companies SET feature_territory = true WHERE id = 2");
    const company = await loadCompany(db, 2);
    const plan = buildDemoPlan({
      companyId: 2,
      companyKey: company.key,
      industry: "PHARMA",
      features: { categories: false },
      today: company.today,
      nowMinutes: company.now_minutes,
      taken: await loadTaken(db, 2),
    });

    // Act
    const written = await db.withTransaction((tx) => writeCompany(tx, {
      company, plan, hashes: { login: HASH, locked: HASH },
    }));
    const counts = await db.query(`SELECT
      (SELECT count(*)::int FROM work_days WHERE company_id = 2) AS days,
      (SELECT count(*)::int FROM work_days WHERE company_id = 2 AND status = 'AUTO_CLOSED') AS closed,
      (SELECT count(*)::int FROM work_day_areas WHERE company_id = 2) AS areas,
      (SELECT count(*)::int FROM work_day_companions WHERE company_id = 2) AS companions`);
    const removed = await db.withTransaction((tx) => removeDemoData(tx, 2));
    const left = await db.query("SELECT count(*)::int AS n FROM work_days WHERE company_id = 2");

    // Assert
    expect(written.workDays).toBe(plan.workDays.length);
    expect(counts.rows[0]).toMatchObject({ days: plan.workDays.length, closed: 1 });
    expect(counts.rows[0].areas).toBeGreaterThan(0);
    expect(counts.rows[0].companions).toBe(plan.workDays.filter((d) => d.companionKey).length);
    expect(removed.workDays).toBe(plan.workDays.length);
    expect(left.rows[0].n).toBe(0);
  });
});
