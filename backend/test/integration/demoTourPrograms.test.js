/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const { writeCompany } = require("../../scripts/seed-demo-data");
const { loadCompany, loadTaken } = require("../../scripts/demo/load");
const { buildDemoPlan } = require("../../scripts/demo/plan");
const { removeDemoData } = require("../../scripts/demo/remove");

const HASH = { passwordHash: "x", passwordSalt: "", passwordIterations: 0 };
const TOUR_TABLES = [
  "tour_programs", "tour_program_days", "tour_program_day_areas", "tour_program_day_clients",
  "tour_program_comments", "tour_program_change_requests", "tour_program_events",
  "tour_program_rules",
];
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

async function countRows() {
  const columns = TOUR_TABLES.map((t) => `(SELECT count(*)::int FROM ${t} WHERE company_id = 2) AS ${t}`);
  const { rows } = await db.query(`SELECT ${columns.join(", ")},
    (SELECT count(*)::int FROM activities WHERE company_id = 2 AND tour_program_day_id IS NOT NULL) AS linked`);
  return rows[0];
}

describe("demo monthly plans against PostgreSQL", () => {
  it("writes plans with days, links and extras, and --remove leaves none behind", async () => {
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
    const tours = plan.tourPrograms;

    // Act
    const written = await db.withTransaction((tx) => writeCompany(tx, {
      company, plan, hashes: { login: HASH, locked: HASH },
    }));
    const after = await countRows();
    const statuses = await db.query(`SELECT status, count(*)::int AS n FROM tour_programs
      WHERE company_id = 2 GROUP BY status`);
    // Linked visits match their plan day: same person, client and local date.
    const mismatched = await db.query(`
      SELECT count(*)::int AS n FROM activities a
      JOIN tour_program_days d ON d.id = a.tour_program_day_id
      JOIN tour_programs tp ON tp.id = d.tour_program_id
      WHERE a.company_id = 2 AND (a.assigned_to <> tp.user_id
        OR (a.due_at AT TIME ZONE 'Asia/Kolkata')::date <> d.work_date
        OR NOT EXISTS (SELECT 1 FROM tour_program_day_clients dc
          WHERE dc.tour_program_day_id = d.id AND dc.account_id = a.account_id))`);
    const removed = await db.withTransaction((tx) => removeDemoData(tx, 2));
    const left = await countRows();

    // Assert
    expect(written.tourPrograms.programs).toBe(tours.programs.length);
    expect(after.tour_programs).toBe(tours.programs.length);
    expect(after.tour_program_days).toBe(tours.programs.reduce((sum, p) => sum + p.days.length, 0));
    expect(after.tour_program_day_areas).toBeGreaterThan(0);
    expect(after.tour_program_day_clients).toBeGreaterThan(after.tour_program_days);
    expect(after.tour_program_change_requests).toBe(written.tourPrograms.changeRequests);
    expect(after.tour_program_events).toBeGreaterThanOrEqual(tours.programs.length * 3);
    expect(after.tour_program_rules).toBe(1);
    expect(after.linked).toBe(written.tourPrograms.linkedVisits + written.tourPrograms.createdVisits);
    expect(written.tourPrograms.linkedVisits).toBeGreaterThan(0);
    expect(Object.fromEntries(statuses.rows.map((r) => [r.status, r.n])).APPROVED).toBeGreaterThan(plan.reps.length - 1);
    expect(mismatched.rows[0].n).toBe(0);
    expect(removed.tourPrograms).toBe(tours.programs.length);
    expect(left).toEqual(Object.fromEntries([...TOUR_TABLES, "linked"].map((t) => [t, 0])));
  });

  it("keeps a company's own plan rules when it already has some", async () => {
    // Arrange
    await db.query(`INSERT INTO tour_program_rules (company_id, min_visits_per_day, created_by, updated_by)
      VALUES (2, 6, NULL, NULL)`);
    const company = await loadCompany(db, 2);
    const plan = buildDemoPlan({
      companyId: 2,
      companyKey: company.key,
      industry: "GENERAL",
      features: { categories: false },
      today: company.today,
      nowMinutes: company.now_minutes,
      taken: await loadTaken(db, 2),
    });

    // Act
    await db.withTransaction((tx) => writeCompany(tx, {
      company, plan, hashes: { login: HASH, locked: HASH },
    }));
    await db.withTransaction((tx) => removeDemoData(tx, 2));
    const { rows } = await db.query("SELECT min_visits_per_day FROM tour_program_rules WHERE company_id = 2");

    // Assert
    expect(rows).toEqual([{ min_visits_per_day: 6 }]);
  });
});
