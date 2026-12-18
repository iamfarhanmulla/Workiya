const fs = require("node:fs");
const path = require("node:path");
const { extractSection, MIGRATIONS_DIR } = require("../../scripts/run-pg-migration");
const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const { mockResponse } = require("../helpers/mockResponse");
const { USERS } = require("../helpers/apiHarness");
const mailService = require("../../src/services/mail.service");
const companyController = require("../../src/controllers/company.controller");
const modules = require("../../src/services/companyModule.service");
const plans = require("../../src/services/plan.service");
const { requireModule } = require("../../src/middleware/requireModule");

const MIGRATION = "20261213100000_WI-TBD_modules_and_plans.sql";
const CTX = {
  companyId: 2, userId: 1, ip: "10.0.0.9", userAgent: "modules-test",
};

let db;
let sendSpy;

beforeAll(async () => {
  db = await useTestDb();
});

afterAll(async () => {
  await db.query(`DELETE FROM plan_modules WHERE plan_id IN
    (SELECT id FROM plans WHERE code LIKE 'GROWTH%')`);
  await db.query("DELETE FROM plans WHERE code LIKE 'GROWTH%'");
  await closeTestDb();
});

beforeEach(async () => {
  await seedBasics();
  sendSpy = jest.spyOn(mailService, "send").mockResolvedValue(true);
});

afterEach(() => {
  sendSpy.mockRestore();
});

async function addCompany(body) {
  const res = mockResponse();
  await companyController.create({
    user: USERS.superAdmin,
    body: {
      admin: { firstName: "Meera", email: `meera.${body.name.length}@new.test` }, ...body,
    },
    ip: "10.0.0.9",
    get: () => "modules-test",
  }, res);
  expect(res.status).toHaveBeenCalledWith(201);
  return res.json.mock.calls[0][0].id;
}

async function refused(companyId, key) {
  const res = mockResponse();
  const next = jest.fn();
  await requireModule(key)({ user: { roleCode: "ADMIN", companyId } }, res, next);
  return next.mock.calls.length === 0;
}

describe("plans and modules against PostgreSQL", () => {
  it("ships the three plans, and seeded companies are on Startup", async () => {
    // Act
    const list = await plans.list();
    const { rows } = await db.query("SELECT plan FROM companies ORDER BY id");

    // Assert
    expect(list.slice(0, 3).map((p) => [p.code, p.userLimit, p.modules])).toEqual([
      ["STARTUP", 50, ["DAILY_REPORTS", "REPORTS"]],
      ["PROFESSIONAL", 200, [
        "VISIT_PLANS", "DAILY_REPORTS", "TOUR_PROGRAMS", "ATTENDANCE", "LEAVES", "REPORTS"]],
      ["ENTERPRISE", null, [
        "VISIT_PLANS", "TERRITORY", "DAILY_REPORTS", "TOUR_PROGRAMS", "ATTENDANCE", "LEAVES",
        "EXPENSES", "REPORTS", "TEAM_LEVELS", "EXCEL_IMPORT"]],
    ]);
    expect(rows).toEqual([{ plan: "STARTUP" }, { plan: "STARTUP" }]);
  });

  it("starts a new company from its plan; the plan wins over the industry setup", async () => {
    // Act
    const professional = await addCompany({
      name: "Medilife", industry: "PHARMA", plan: "PROFESSIONAL",
    });
    const enterprise = await addCompany({
      name: "Big Pharma Co", industry: "PHARMA", plan: "ENTERPRISE",
    });

    // Assert
    expect(await modules.enabledKeys(professional)).toEqual([
      "PEOPLE", "CLIENTS", "VISITS", "VISIT_PLANS", "DAILY_REPORTS", "TOUR_PROGRAMS",
      "ATTENDANCE", "LEAVES", "REPORTS",
    ]);
    const { rows } = await db.query(
      "SELECT feature_territory, feature_team_levels FROM companies WHERE id = @id",
      { id: enterprise },
    );
    expect(rows[0]).toEqual({ feature_territory: true, feature_team_levels: true });
    expect(await refused(professional, "TERRITORY")).toBe(true);
    expect(await refused(enterprise, "TERRITORY")).toBe(false);
  });

  it(
    "switches modules for one company, keeps history and refuses the switched-off routes",
    async () => {
      // Act
      await modules.saveModules(CTX, { REPORTS: false, EXCEL_IMPORT: true });
      await modules.saveModules(CTX, { REPORTS: true });
      await modules.saveModules(CTX, { REPORTS: false });

      // Assert
      expect(await refused(2, "REPORTS")).toBe(true);
      expect(await refused(2, "EXCEL_IMPORT")).toBe(false);
      expect(await refused(1, "REPORTS")).toBe(false);
      const history = await db.query(`SELECT h.enabled FROM company_modules_history h
        JOIN company_modules m ON m.id = h.id
        WHERE m.company_id = 2 AND m.module_key = 'REPORTS' ORDER BY h.valid_to`);
      expect(history.rows).toEqual([{ enabled: false }, { enabled: true }]);
      const audit = await db.query(`SELECT event_type FROM audit_logs
        WHERE entity_type = 'CompanyModules' AND entity_id = '2' ORDER BY id DESC LIMIT 1`);
      expect(audit.rows).toEqual([{ event_type: "COMPANY_MODULES_CHANGED" }]);
    },
  );

  it("moves a company to another plan and back to the plan's modules", async () => {
    // Arrange
    await modules.saveModules(CTX, { ATTENDANCE: true });

    // Act
    const enterprise = await modules.changePlan(CTX, "ENTERPRISE");
    await modules.saveModules(CTX, { EXPENSES: false });
    const reset = await modules.resetToPlan(CTX);

    // Assert
    expect(enterprise.plan.code).toBe("ENTERPRISE");
    expect(enterprise.modules.every((m) => m.enabled)).toBe(true);
    expect(reset.modules.find((m) => m.key === "EXPENSES").enabled).toBe(true);
    const { rows } = await db.query(
      "SELECT plan, feature_territory FROM companies WHERE id = 2",
    );
    expect(rows[0]).toEqual({ plan: "ENTERPRISE", feature_territory: true });
  });

  it("adds and edits a plan; a running company keeps its own modules", async () => {
    // Arrange
    const plan = await plans.create(CTX, { name: "Growth", userLimit: 80, modules: ["REPORTS"] });
    await modules.changePlan(CTX, plan.code);

    // Act
    const edited = await plans.update(CTX, plan.id, {
      name: "Growth", userLimit: 90, modules: ["REPORTS", "EXCEL_IMPORT"],
    });

    // Assert
    expect(edited).toMatchObject({ code: "GROWTH", userLimit: 90 });
    expect(await refused(2, "EXCEL_IMPORT")).toBe(true);
    await expect(plans.create(CTX, { name: "growth", modules: [] }))
      .rejects.toMatchObject({ status: 409 });
  });

  it("refuses a company on a plan that does not exist", async () => {
    // Act / Assert
    await expect(db.query("UPDATE companies SET plan = 'GOLD' WHERE id = 2"))
      .rejects.toMatchObject({ code: "23503" });
  });

  it("keeps what existing companies use when the migration runs on live data", async () => {
    // Arrange
    // eslint-disable-next-line n/no-sync -- test reads the migration file once
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, MIGRATION), "utf8");
    const undo = new Error("undo");
    let after;

    // Act
    const run = db.withTransaction(async (tx) => {
      await tx.query(extractSection(sql, "down"));
      await tx.query(`UPDATE companies SET plan = CASE id WHEN 1 THEN 'Professional'
        ELSE NULL END, feature_territory = (id = 2)`);
      await tx.query(extractSection(sql, "up"));
      after = await tx.query(`SELECT c.id, c.plan, m.module_key, m.enabled
        FROM companies c JOIN company_modules m ON m.company_id = c.id
        WHERE m.module_key IN ('VISIT_PLANS', 'EXCEL_IMPORT', 'ATTENDANCE', 'EXPENSES')
        ORDER BY c.id, m.module_key`);
      throw undo;
    });

    // Assert
    await expect(run).rejects.toBe(undo);
    expect(after.rows.map((r) => [r.id, r.plan, r.module_key, r.enabled])).toEqual([
      [1, "PROFESSIONAL", "ATTENDANCE", true],
      [1, "PROFESSIONAL", "EXCEL_IMPORT", true],
      [1, "PROFESSIONAL", "EXPENSES", false],
      [1, "PROFESSIONAL", "VISIT_PLANS", true],
      [2, "STARTUP", "ATTENDANCE", false],
      [2, "STARTUP", "EXCEL_IMPORT", true],
      [2, "STARTUP", "EXPENSES", false],
      [2, "STARTUP", "VISIT_PLANS", true],
    ]);
  });
});
