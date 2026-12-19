const db = require("../config/db");
const { personJson } = require("./workDaySql");
const { userNameSql } = require("./activity.repository");

// What a monthly plan is made of: the person's clients (with their visit targets), area
// centres and the people involved.

const ASSIGNED = `account_assignments aa
  JOIN accounts a ON a.company_id = aa.company_id AND a.id = aa.account_id
    AND a.is_active AND NOT a.is_deleted AND a.list_status = 'LISTED'`;

// The people's clients (active assignments on active clients; assigned = true, needed = own
// target else the category's) plus clients still on their plan days but no longer theirs
// (assigned = false, needed NULL), so a plan always shows what it holds.
async function clientsFor(companyId, userIds, programIds = []) {
  if (userIds.length === 0) return [];
  const { rows } = await db.query(`
    WITH wanted AS (
      SELECT aa.user_id, aa.account_id,
        COALESCE(aa.visits_per_month, cat.visits_per_month)::int AS needed, true AS assigned
      FROM ${ASSIGNED}
      LEFT JOIN client_categories cat ON cat.id = a.category_id AND NOT cat.is_deleted
      WHERE aa.company_id = @companyId AND NOT aa.is_deleted AND aa.user_id = ANY(@userIds::int[])
      UNION
      SELECT tp.user_id, dc.account_id, NULL::int, false
      FROM tour_program_day_clients dc
      JOIN tour_program_days d ON d.id = dc.tour_program_day_id AND NOT d.is_deleted
      JOIN tour_programs tp ON tp.id = d.tour_program_id
      WHERE dc.company_id = @companyId AND NOT dc.is_deleted
        AND tp.id = ANY(@programIds::int[])
        AND NOT EXISTS (SELECT 1 FROM ${ASSIGNED}
          WHERE aa.user_id = tp.user_id AND aa.account_id = dc.account_id AND NOT aa.is_deleted)
    )
    SELECT w.user_id, a.id, a.name, w.needed, w.assigned, a.area_id, ar.name AS area_name,
      ct.code AS type_code, ct.singular AS type_name, ct.plural AS type_plural,
      ct.sort_order AS type_sort, cat.id AS category_id, cat.name AS category,
      cat.sort_order AS category_sort, cat.color AS category_color,
      cat.visits_per_month AS visits_each
    FROM wanted w
    JOIN accounts a ON a.id = w.account_id AND a.company_id = @companyId
    LEFT JOIN areas ar ON ar.id = a.area_id AND NOT ar.is_deleted
    LEFT JOIN client_types ct ON ct.id = a.client_type_id AND NOT ct.is_deleted
    LEFT JOIN client_categories cat ON cat.id = a.category_id AND NOT cat.is_deleted
    ORDER BY w.user_id, a.name, a.id`, { companyId, userIds, programIds });
  return rows;
}

// Areas with their centre: the average place of the area's active clients that have one.
async function areaCentres(companyId, areaIds) {
  if (areaIds.length === 0) return [];
  const { rows } = await db.query(`
    SELECT ar.id, ar.name, avg(a.latitude)::float8 AS latitude,
      avg(a.longitude)::float8 AS longitude
    FROM areas ar
    LEFT JOIN accounts a ON a.company_id = ar.company_id AND a.area_id = ar.id
      AND a.is_active AND NOT a.is_deleted AND a.list_status = 'LISTED' AND a.latitude IS NOT NULL
      AND a.longitude IS NOT NULL
    WHERE ar.company_id = @companyId AND ar.id = ANY(@areaIds::int[]) AND NOT ar.is_deleted
    GROUP BY ar.id, ar.name
    ORDER BY ar.name, ar.id`, { companyId, areaIds });
  return rows;
}

// Active areas of the company among the ids.
async function validAreaIds(companyId, ids) {
  if (ids.length === 0) return [];
  const { rows } = await db.query(`
    SELECT id FROM areas
    WHERE company_id = @companyId AND is_active AND NOT is_deleted AND id = ANY(@ids::int[])`, {
    companyId, ids,
  });
  return rows.map((row) => row.id);
}

const PEOPLE_COLUMNS = `u.id, ${personJson("u.id")} AS person, ${userNameSql("u")} AS name,
  u.manager_id, ${personJson("u.manager_id")} AS manager_json, r.code AS role_code, u.email,
  u.branch_id, u.designation_id`;

const PEOPLE_FROM = `FROM users u JOIN roles r ON r.id = u.role_id
  WHERE u.company_id = @companyId AND NOT u.is_deleted AND r.code IN ('MANAGER', 'EMPLOYEE')`;

// Managers / Employees. scope: { teamManagerId } (their team, not themselves) or
// { exceptUserId } (the company but them): active people only; { userIds }: those people,
// switched off or not (their plans stay readable).
async function people(companyId, scope) {
  const params = { companyId };
  let filter = "";
  if (scope.userIds) {
    Object.assign(params, { userIds: scope.userIds });
    filter = "AND u.id = ANY(@userIds::int[])";
  } else if (scope.teamManagerId) {
    Object.assign(params, { teamManagerId: scope.teamManagerId });
    filter = "AND u.is_active"
      + " AND u.id IN (SELECT user_id FROM user_team(@companyId::int, @teamManagerId::int))";
  } else {
    Object.assign(params, { exceptUserId: scope.exceptUserId ?? 0 });
    filter = "AND u.is_active AND u.id <> @exceptUserId";
  }
  const { rows } = await db.query(`SELECT ${PEOPLE_COLUMNS} ${PEOPLE_FROM} ${filter}
    ORDER BY name, u.id`, params);
  return rows;
}

// The person's managers up the "Reports to" chain (nearest first), at most `levels`.
async function managerChain(companyId, userId, levels) {
  const { rows } = await db.query(`
    WITH RECURSIVE chain (id, depth) AS (
      SELECT u.manager_id, 1 FROM users u
      WHERE u.company_id = @companyId AND u.id = @userId AND u.manager_id IS NOT NULL
      UNION
      SELECT u.manager_id, c.depth + 1 FROM users u JOIN chain c ON u.id = c.id
      WHERE u.company_id = @companyId AND u.manager_id IS NOT NULL AND c.depth < @levels
    )
    SELECT ${personJson("u.id")} AS person
    FROM chain c JOIN users u ON u.id = c.id
    WHERE u.company_id = @companyId AND NOT u.is_deleted AND u.is_active AND u.id <> @userId
    ORDER BY c.depth`, { companyId, userId, levels });
  return rows.map((row) => row.person);
}

// Clients by id as PlanClient rows (for change requests).
async function accountsByIds(companyId, ids) {
  if (ids.length === 0) return [];
  const { rows } = await db.query(`
    SELECT a.id, a.name, ct.singular AS type_name, cat.name AS category, a.area_id,
      ar.name AS area_name
    FROM accounts a
    LEFT JOIN areas ar ON ar.id = a.area_id AND NOT ar.is_deleted
    LEFT JOIN client_types ct ON ct.id = a.client_type_id AND NOT ct.is_deleted
    LEFT JOIN client_categories cat ON cat.id = a.category_id AND NOT cat.is_deleted
    WHERE a.company_id = @companyId AND a.id = ANY(@ids::int[])`, { companyId, ids });
  return rows;
}

module.exports = {
  clientsFor, areaCentres, validAreaIds, people, managerChain, accountsByIds,
};
