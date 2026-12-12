const db = require("../config/db");
const { ROLES } = require("../constants/roles");

const USER_NAME = "concat_ws(' ', u.first_name, u.last_name)";

// Role, manager, designation level and state of some of a company's people.
async function peopleBasics(companyId, ids) {
  if (ids.length === 0) {
    return [];
  }
  const { rows } = await db.query(
    `SELECT u.id, r.code AS role_code, u.manager_id, u.is_active, d.level AS designation_level,
       d.name AS designation_name, ${USER_NAME} AS name
     FROM users u
     JOIN roles r ON r.id = u.role_id
     LEFT JOIN designations d ON d.company_id = u.company_id AND d.id = u.designation_id
       AND NOT d.is_deleted
     WHERE u.company_id = @companyId AND u.id = ANY(@ids::int[]) AND NOT u.is_deleted`,
    { companyId, ids },
  );
  return rows;
}

// Ids of everyone somewhere below managerId.
async function teamOf(companyId, managerId) {
  const { rows } = await db.query(
    "SELECT user_id FROM user_team(@companyId, @managerId)",
    { companyId, managerId },
  );
  return rows.map((r) => r.user_id);
}

// Whether `userId` is somewhere below `managerId`.
async function isBelow(companyId, managerId, userId) {
  const { rowCount } = await db.query(
    "SELECT 1 FROM user_team(@companyId, @managerId) WHERE user_id = @userId",
    { companyId, managerId, userId },
  );
  return rowCount > 0;
}

// Only these tables can be counted; the name is put into the SQL text.
const COUNTABLE = new Set(["branches", "areas"]);

async function countKnown(companyId, table, ids) {
  if (!COUNTABLE.has(table)) {
    throw new Error(`countKnown: ${table} is not allowed.`);
  }
  if (ids.length === 0) {
    return 0;
  }
  const { rows } = await db.query(
    `SELECT count(*)::int AS n FROM ${table}
     WHERE company_id = @companyId AND id = ANY(@ids::int[]) AND NOT is_deleted`,
    { companyId, ids },
  );
  return rows[0].n;
}

const DESIGNATION_SQL = `SELECT access_role FROM designations
  WHERE company_id = @companyId AND id = @id AND NOT is_deleted`;

async function designationAccess(companyId, id) {
  const { rows } = await db.query(DESIGNATION_SQL, { companyId, id });
  return rows[0] ? rows[0].access_role : null;
}

// Makes the areas a person covers exactly areaIds.
async function setUserAreas(companyId, userId, areaIds, actorId, tx = db) {
  await tx.query(
    `UPDATE area_assignments SET is_deleted = true, updated_at = now(), updated_by = @actorId
     WHERE company_id = @companyId AND user_id = @userId AND NOT is_deleted
       AND NOT (area_id = ANY(@areaIds::int[]))`,
    {
      companyId, userId, areaIds, actorId,
    },
  );
  await tx.query(
    `INSERT INTO area_assignments (company_id, area_id, user_id, created_by, updated_by)
     SELECT @companyId, x.area_id, @userId, @actorId, @actorId
     FROM unnest(@areaIds::int[]) AS x (area_id)
     ON CONFLICT (area_id, user_id) WHERE NOT is_deleted DO NOTHING`,
    {
      companyId, userId, areaIds, actorId,
    },
  );
}

// Everyone in the company who can be in the tree (admins, managers, employees).
async function listTeam(companyId) {
  const { rows } = await db.query(
    `SELECT u.id, ${USER_NAME} AS name, u.email, u.manager_id, u.is_active, r.code AS role_code,
       u.designation_id, d.name AS designation_name, d.level AS designation_level,
       u.branch_id, b.name AS branch_name,
       (SELECT count(*)::int FROM area_assignments aa
         WHERE aa.user_id = u.id AND NOT aa.is_deleted) AS area_count,
       (SELECT count(*)::int FROM account_assignments x
         WHERE x.user_id = u.id AND NOT x.is_deleted) AS client_count
     FROM users u
     JOIN roles r ON r.id = u.role_id
     LEFT JOIN designations d ON d.company_id = u.company_id AND d.id = u.designation_id
     LEFT JOIN branches b ON b.company_id = u.company_id AND b.id = u.branch_id
     WHERE u.company_id = @companyId AND NOT u.is_deleted
       AND r.code IN (@admin, @manager, @employee)
     ORDER BY d.level NULLS LAST, u.first_name, u.id`,
    {
      companyId, admin: ROLES.ADMIN, manager: ROLES.MANAGER, employee: ROLES.EMPLOYEE,
    },
  );
  return rows;
}

// Moves a leaving person's work to their replacement: areas, hand-made client assignments,
// open visits and (moveReports: only to a manager) their direct reports. Rows already held by
// `toId` are kept once.
async function takeOver(companyId, fromId, toId, actorId, tx, { moveReports = true } = {}) {
  const params = {
    companyId, fromId, toId, actorId,
  };
  const areas = await tx.query(
    `WITH moved AS (
       UPDATE area_assignments SET is_deleted = true, updated_at = now(), updated_by = @actorId
       WHERE company_id = @companyId AND user_id = @fromId AND NOT is_deleted
       RETURNING area_id)
     INSERT INTO area_assignments (company_id, area_id, user_id, created_by, updated_by)
     SELECT @companyId, area_id, @toId, @actorId, @actorId FROM moved
     ON CONFLICT (area_id, user_id) WHERE NOT is_deleted DO NOTHING`,
    params,
  );
  const clients = await tx.query(
    `WITH moved AS (
       UPDATE account_assignments SET is_deleted = true, updated_at = now(),
         updated_by = @actorId
       WHERE company_id = @companyId AND user_id = @fromId AND NOT is_deleted
         AND source = 'MANUAL'
       RETURNING account_id, visits_per_month)
     INSERT INTO account_assignments (company_id, account_id, user_id, visits_per_month,
       source, created_by, updated_by)
     SELECT @companyId, account_id, @toId, visits_per_month, 'MANUAL', @actorId, @actorId
     FROM moved
     ON CONFLICT (account_id, user_id) WHERE NOT is_deleted DO NOTHING`,
    params,
  );
  const visits = await tx.query(
    `UPDATE activities SET assigned_to = @toId, updated_at = now(), updated_by = @actorId
     WHERE company_id = @companyId AND assigned_to = @fromId AND NOT is_deleted
       AND status IN ('Pending', 'InProgress')`,
    params,
  );
  const reports = !moveReports ? { rowCount: 0 } : await tx.query(
    `UPDATE users SET manager_id = @toId, updated_at = now(), updated_by = @actorId
     WHERE company_id = @companyId AND manager_id = @fromId AND NOT is_deleted
       AND id <> @toId`,
    params,
  );
  return {
    areas: areas.rowCount,
    clients: clients.rowCount,
    visits: visits.rowCount,
    reports: reports.rowCount,
  };
}

// Active people of the company holding one of roleCodes, for a "Reports to" choice: admins
// first, then by designation level (highest first) and name.
async function reportsToCandidates(companyId, roleCodes) {
  const { rows } = await db.query(
    `SELECT u.id, ${USER_NAME} AS name, r.code AS role_code, d.name AS designation_name
     FROM users u
     JOIN roles r ON r.id = u.role_id
     LEFT JOIN designations d ON d.company_id = u.company_id AND d.id = u.designation_id
       AND NOT d.is_deleted
     WHERE u.company_id = @companyId AND NOT u.is_deleted AND u.is_active
       AND r.code = ANY(@roleCodes::text[])
     ORDER BY (r.code = @admin) DESC, d.level DESC NULLS LAST, u.first_name, u.id`,
    { companyId, roleCodes, admin: ROLES.ADMIN },
  );
  return rows;
}

module.exports = {
  reportsToCandidates,
  teamOf,
  peopleBasics,
  isBelow,
  countKnown,
  designationAccess,
  setUserAreas,
  listTeam,
  takeOver,
};
