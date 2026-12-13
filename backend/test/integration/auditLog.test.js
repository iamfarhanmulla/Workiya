const { useTestDb, closeTestDb, seedBasics } = require("./helpers/testDb");
const { mockResponse } = require("../helpers/mockResponse");
const { USERS } = require("../helpers/apiHarness");
const mailService = require("../../src/services/mail.service");
const companyController = require("../../src/controllers/company.controller");
const userController = require("../../src/controllers/user.controller");
const employeeController = require("../../src/controllers/employee.controller");
const auditLog = require("../../src/services/auditLog.service");

let db;
let since;
let sendSpy;

function request(body, params = {}, user = USERS.superAdmin) {
  return {
    user, body, params, ip: "10.0.0.9", get: () => "audit-log-test",
  };
}

// The Users page "Edit user" request for employee 30 (Globex, reports to manager 20).
const EVE = Object.freeze({
  firstName: "Eve",
  lastName: "Employee",
  email: "eve@globex.test",
  username: "employee",
  displayName: "Eve Employee",
  roleId: 3,
  companyId: 2,
  managerId: 20,
  isActive: 1,
});

// audit_logs is append-only (never emptied between tests): read only this test's entries.
async function entries(eventType) {
  const { rows } = await db.query(
    `
    SELECT entity_id, company_id, performed_by, old_value, new_value
    FROM audit_logs WHERE event_type = @eventType AND performed_at >= @since ORDER BY id`,
    { eventType, since },
  );
  return rows;
}

beforeAll(async () => {
  db = await useTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

beforeEach(async () => {
  await seedBasics();
  const { rows } = await db.query("SELECT now() AS now");
  since = rows[0].now;
  sendSpy = jest.spyOn(mailService, "send").mockResolvedValue(true);
});

afterEach(() => {
  sendSpy.mockRestore();
});

describe("audit entries for company and people changes", () => {
  it("records a new company, an edit (only what changed) and a deactivation", async () => {
    // Act
    const created = mockResponse();
    await companyController.create(request({
      name: "Medilife",
      city: "Pune",
      industry: "PHARMA",
      admin: { firstName: "Meera", email: "meera@medilife.test" },
    }), created);
    const { id } = created.json.mock.calls[0][0];
    await companyController.update(request({
      name: "Medilife", key: "medilife", city: "Mumbai", plan: "STARTUP", isActive: true,
    }, {
      id: String(id),
    }), mockResponse());
    await companyController.toggleStatus(
      request({ isActive: false }, { id: String(id) }),
      mockResponse(),
    );

    // Assert
    const [add] = await entries("COMPANY_CREATED");
    expect(add).toMatchObject({ entity_id: String(id), company_id: id, performed_by: 1 });
    expect(add.new_value).toMatchObject({ name: "Medilife", city: "Pune", industry: "PHARMA" });
    expect((await entries("COMPANY_UPDATED"))[0])
      .toMatchObject({ old_value: { city: "Pune" }, new_value: { city: "Mumbai" } });
    expect((await entries("COMPANY_STATUS_CHANGED"))[0].new_value).toEqual({ isActive: false });
  });

  it("records a person's edit and deletion, never their password", async () => {
    // Act
    const edit = request({ ...EVE, firstName: "Evelyn", password: "Str0ng!Pass#1" }, { id: "30" });
    await userController.update(edit, mockResponse());
    await employeeController.toggleStatus(
      request({ isActive: false }, { id: "30" }),
      mockResponse(),
    );
    await employeeController.remove(request({}, { id: "30" }), mockResponse());

    // Assert
    const [edited] = await entries("USER_UPDATED");
    expect(edited).toMatchObject({
      entity_id: "30",
      company_id: 2,
      old_value: { firstName: "Eve" },
      new_value: { firstName: "Evelyn" },
    });
    expect((await entries("USER_PASSWORD_RESET"))).toHaveLength(1);
    expect((await entries("USER_STATUS_CHANGED"))[0].new_value).toEqual({ isActive: false });
    const [removed] = await entries("USER_DELETED");
    expect(removed.old_value).toMatchObject({ email: "eve@globex.test", role: "EMPLOYEE" });
    const { rows } = await db.query(
      "SELECT count(*)::int AS n FROM audit_logs WHERE performed_at >= @since"
      + " AND (old_value::text ILIKE '%Str0ng%' OR new_value::text ILIKE '%Str0ng%')",
      { since },
    );
    expect(rows[0].n).toBe(0);
  });
});

describe("reading the audit log", () => {
  it("filters by company, category, person and time, newest first, 15 a page", async () => {
    // Arrange: 16 sign-ins for Globex's admin, one module change, one other company's entry.
    await db.query(`
      INSERT INTO audit_logs (event_type, entity_type, entity_id, company_id, performed_by,
        performed_at, ip_address)
      SELECT 'AUTH_LOGIN_SUCCESS', 'User', '10', 2, 10, @since::timestamptz + n * interval '1 s',
        '49.36.0.' || n
      FROM generate_series(1, 16) AS n`, { since });
    await db.query(
      `
      INSERT INTO audit_logs (event_type, entity_type, entity_id, company_id, performed_by,
        performed_at, new_value)
      VALUES ('COMPANY_MODULES_CHANGED', 'CompanyModules', '2', 2, 1,
          @since::timestamptz + interval '1 min', '{"REPORTS": false}'),
        ('AUTH_LOGIN_SUCCESS', 'User', '40', 1, 40, @since::timestamptz + interval '2 s', NULL)`,
      { since },
    );
    const from = since;

    // Act
    const all = await auditLog.list({ companyId: 2, from });
    const second = await auditLog.list({ companyId: 2, from, page: 2 });
    const platform = await auditLog.list({ from, category: "PLATFORM" });
    const byName = await auditLog.list({ from, search: "otto" });
    const byIp = await auditLog.list({ from, search: "49.36.0.16" });
    const later = await auditLog.list({ from: new Date(Date.now() + 3600000) });

    // Assert
    expect(all.total).toBe(17);
    expect(all.items).toHaveLength(15);
    expect(all.items[0]).toMatchObject({
      eventType: "COMPANY_MODULES_CHANGED",
      category: "PLATFORM",
      company: { id: 2, name: "Globex" },
      actor: { id: 1, name: "Super Admin", role: "SUPER_ADMIN" },
    });
    expect(all.items[1]).toMatchObject({ targetName: "Ada Admin", ipAddress: "49.36.0.16" });
    expect(second.items).toHaveLength(2);
    expect(platform.items.map((i) => i.eventType)).toEqual(["COMPANY_MODULES_CHANGED"]);
    expect(byName.items.map((i) => i.actor.name)).toEqual(["Otto Other"]);
    expect(byIp.total).toBe(1);
    expect(later.total).toBe(0);
  });

  it("exports matching entries as CSV and logs the export", async () => {
    // Arrange
    await db.query(`INSERT INTO audit_logs (event_type, entity_type, company_id, performed_by)
      VALUES ('TERMINOLOGY_UPDATED', 'CompanyTerminology', 2, 10)`);

    // Act
    const { csv, rows } = await auditLog.exportCsv(
      { userId: 1, ip: "10.0.0.9", userAgent: "audit-log-test" },
      { companyId: 2, from: since, category: "SETTINGS" },
    );

    // Assert
    expect(rows).toBe(1);
    expect(csv).toContain('"Ada Admin","ADMIN","Globex","TERMINOLOGY_UPDATED"');
    expect((await entries("AUDIT_LOG_EXPORTED"))[0]).toMatchObject({
      performed_by: 1, company_id: 2, new_value: { rows: 1 },
    });
  });
});
