const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const { writeCompany } = require("../../scripts/seed-demo-data");
const { loadCompany, loadTaken } = require("../../scripts/demo/load");
const { buildDemoPlan } = require("../../scripts/demo/plan");
const { removeDemoData } = require("../../scripts/demo/remove");
const reportService = require("../../src/services/report.service");
const { USERS } = require("../helpers/apiHarness");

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

// "2026-12" -> "2026-11"
function previousMonth(month) {
  const [year, mon] = month.split("-").map(Number);
  return new Date(Date.UTC(year, mon - 2, 1)).toISOString().slice(0, 7);
}

async function count(sql) {
  const { rows } = await db.query(sql);
  return Number(rows[0].total);
}

async function seedGlobex(industry) {
  const company = await loadCompany(db, 2);
  const plan = buildDemoPlan({
    companyId: 2,
    companyKey: company.key,
    industry,
    features: { categories: false },
    today: company.today,
    nowMinutes: company.now_minutes,
    taken: await loadTaken(db, 2),
  });
  return db.withTransaction((tx) => writeCompany(tx, {
    company, plan, hashes: { login: HASH, locked: HASH },
  }));
}

describe("demo data against PostgreSQL", () => {
  it("feeds the coverage report and --remove clears it all", async () => {
    // Act
    const written = await seedGlobex("FIELD_SERVICE");
    const report = await reportService.coverage(USERS.admin, {});
    // Early in a month nearly every visit is still pending, so check done/missed on last month.
    const lastMonth = await reportService.coverage(USERS.admin, {
      month: previousMonth(report.month),
    });

    // Assert
    expect(written.people).toBeGreaterThan(0);
    expect(report.totals.target).toBeGreaterThan(0);
    expect(lastMonth.totals.completed + lastMonth.totals.missed).toBeGreaterThan(0);
    expect(await count("SELECT count(*) AS total FROM submissions")).toBeGreaterThan(0);
    expect(await count("SELECT count(*) AS total FROM activities WHERE source = 'MANUAL'"))
      .toBeGreaterThan(0);

    // Act
    await db.withTransaction((tx) => removeDemoData(tx, 2));

    // Assert
    expect(await count("SELECT count(*) AS total FROM activities")).toBe(0);
    expect(await count("SELECT count(*) AS total FROM accounts")).toBe(0);
    expect(await count("SELECT count(*) AS total FROM users WHERE remarks = 'DEMO_DATA'")).toBe(0);
  });

  it("replaces earlier demo data instead of adding a second copy", async () => {
    // Act
    const first = await seedGlobex("PHARMA");
    const second = await seedGlobex("PHARMA");

    // Assert
    expect(second.removed).toBeTruthy();
    // Waiting new clients from the demo client changes are not counted as clients.
    expect(await count("SELECT count(*) AS total FROM accounts"
      + " WHERE NOT is_deleted AND list_status = 'LISTED'"))
      .toBe(first.clients);
  });
});
