const db = require("../../../src/config/db");

const SCHEMA_PATTERN = /^it_\d+_\d+$/;

// Data tables in delete order. audit_logs is append-only (TRUNCATE is rejected by a trigger),
// so tests must filter it by their own entity ids instead of clearing it.
const DATA_TABLES = Object.freeze([
  "announcement_dismissals", "announcements_history", "announcements",
  "client_change_requests_history", "client_change_requests", "client_change_rules_history",
  "client_change_rules",
  "tour_program_events", "tour_program_change_requests_history",
  "tour_program_change_requests", "tour_program_comments", "tour_program_day_clients",
  "tour_program_day_areas", "tour_program_days_history", "tour_program_days",
  "tour_programs_history", "tour_programs", "tour_program_rules_history",
  "tour_program_rules",
  "work_day_missed_visits", "work_day_companions", "work_day_areas", "submission_companions",
  "work_days_history", "work_days", "day_types_history", "day_types", "travel_modes",
  "attendance_rules_history", "attendance_rules",
  "submissions_history", "submissions",
  "activities_history", "activities",
  "account_assignments_history", "account_assignments",
  "accounts_history", "accounts",
  "area_assignments_history", "area_assignments", "areas_history", "areas",
  "branches",
  "client_categories", "client_types",
  "activity_types", "custom_field_definitions", "company_terminology",
  "password_reset_codes", "refresh_tokens", "users", "designations",
  "company_modules_history", "company_modules", "role_permissions_history", "role_permissions",
  "companies",
  "roles", "genders",
]);

function sameDatabase(a, b) {
  if (!a || !b) {
    return false;
  }
  const left = new URL(a);
  const right = new URL(b);
  return left.hostname.replace("-pooler", "") === right.hostname.replace("-pooler", "")
    && left.pathname === right.pathname;
}

// DATABASE_URL_TEST, refusing to run against the main database (DATABASE_URL / _DIRECT).
function resolveTestUrl(env = process.env) {
  const url = env.DATABASE_URL_TEST;
  if (!url) {
    throw new Error("DATABASE_URL_TEST is not set: integration tests need a separate database.");
  }
  if (sameDatabase(url, env.DATABASE_URL) || sameDatabase(url, env.DATABASE_URL_DIRECT)) {
    throw new Error("DATABASE_URL_TEST points at the main database; refusing to run.");
  }
  return url;
}

// The per-run schema created by globalSetup (TEST_SCHEMA).
function testSchema(env = process.env) {
  const schema = env.TEST_SCHEMA;
  if (!schema || !SCHEMA_PATTERN.test(schema)) {
    throw new Error("TEST_SCHEMA is not set: run integration tests with npm run test:integration.");
  }
  return schema;
}

// Points src/config/db (the module every repository uses) at the run's schema and returns it.
// Call in beforeAll; call closeTestDb() in afterAll.
async function useTestDb() {
  await db.configure({ url: resolveTestUrl(), searchPath: [testSchema(), "public"] });
  return db;
}

async function closeTestDb() {
  await db.closePool();
}

// Empties every data table (except audit_logs) and restarts their ids.
async function resetData() {
  await db.query(`TRUNCATE ${DATA_TABLES.join(", ")} RESTART IDENTITY CASCADE`);
}

async function syncIdentity(table) {
  await db.query(
    `SELECT setval(pg_get_serial_sequence('${table}', 'id'), (SELECT max(id) FROM ${table}))`,
  );
}

const SEED_SQL = `
  INSERT INTO genders (id, name, code) VALUES
    (1, 'Male', 'M'), (2, 'Female', 'F'), (3, 'Other', 'O');
  INSERT INTO roles (id, name, code) VALUES
    (1, 'Super Admin', 'SUPER_ADMIN'), (2, 'Admin', 'ADMIN'),
    (3, 'Employee', 'EMPLOYEE'), (4, 'Manager', 'MANAGER');
  INSERT INTO companies (id, name, key) VALUES (1, 'Acme', 'acme'), (2, 'Globex', 'globex');
  INSERT INTO users (id, company_id, role_id, manager_id, username, first_name, last_name,
    display_name, email, password_hash) VALUES
    (1, NULL, 1, NULL, 'super', 'Super', 'Admin', 'Super Admin', 'super@acme.test', 'x'),
    (10, 2, 2, NULL, 'admin', 'Ada', 'Admin', 'Ada Admin', 'admin@globex.test', 'x'),
    (20, 2, 4, NULL, 'manager', 'Max', 'Manager', 'Max Manager', 'manager@globex.test', 'x'),
    (30, 2, 3, 20, 'employee', 'Eve', 'Employee', 'Eve Employee', 'eve@globex.test', 'x'),
    (40, 1, 3, NULL, 'other', 'Otto', 'Other', 'Otto Other', 'otto@acme.test', 'x')`;

// resetData() plus reference data and users matching test/helpers/apiHarness USERS:
// company 2 holds admin 10, manager 20 and employee 30 (managed by 20); company 1 holds
// employee 40. Super admin 1 belongs to no company (company_id NULL). Role ids:
// 1 SUPER_ADMIN, 2 ADMIN, 3 EMPLOYEE, 4 MANAGER.
async function seedBasics() {
  await resetData();
  await db.query(SEED_SQL);
  await Promise.all(["genders", "roles", "companies", "users"].map(syncIdentity));
  return {
    companyIds: { acme: 1, globex: 2 },
    userIds: {
      superAdmin: 1, admin: 10, manager: 20, employee: 30, otherCompanyEmployee: 40,
    },
    roleIds: {
      SUPER_ADMIN: 1, ADMIN: 2, EMPLOYEE: 3, MANAGER: 4,
    },
  };
}

module.exports = {
  SCHEMA_PATTERN,
  resolveTestUrl,
  testSchema,
  useTestDb,
  closeTestDb,
  resetData,
  seedBasics,
};
