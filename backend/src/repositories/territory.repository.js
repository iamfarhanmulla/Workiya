const db = require("../config/db");

const USER_NAME = "concat_ws(' ', u.first_name, u.last_name)";

const BRANCH_COLUMNS = `b.id, b.name, b.state, b.is_active,
  (SELECT count(*)::int FROM areas ar
    WHERE ar.company_id = b.company_id AND ar.branch_id = b.id AND NOT ar.is_deleted)
    AS area_count,
  (SELECT count(*)::int FROM users u
    WHERE u.company_id = b.company_id AND u.branch_id = b.id AND NOT u.is_deleted)
    AS people_count,
  (SELECT count(*)::int FROM accounts a
    JOIN areas ar ON ar.company_id = a.company_id AND ar.id = a.area_id
    WHERE a.company_id = b.company_id AND ar.branch_id = b.id AND NOT a.is_deleted)
    AS client_count`;

const AREA_COLUMNS = `ar.id, ar.branch_id, b.name AS branch_name, ar.name, ar.area_type,
  ar.distance_km, ar.is_active,
  (SELECT count(*)::int FROM accounts a
    WHERE a.company_id = ar.company_id AND a.area_id = ar.id AND NOT a.is_deleted)
    AS client_count,
  COALESCE((SELECT json_agg(json_build_object('id', u.id, 'name', ${USER_NAME})
              ORDER BY u.first_name, u.id)
            FROM area_assignments aa
            JOIN users u ON u.company_id = aa.company_id AND u.id = aa.user_id
              AND NOT u.is_deleted
            WHERE aa.area_id = ar.id AND NOT aa.is_deleted), '[]'::json) AS people`;

const AREA_FROM = `FROM areas ar
  JOIN branches b ON b.company_id = ar.company_id AND b.id = ar.branch_id`;

// tx: the caller's transaction (withTransaction), or the pool when omitted.
async function listBranches(companyId, tx = db) {
  const { rows } = await tx.query(
    `SELECT ${BRANCH_COLUMNS} FROM branches b
     WHERE b.company_id = @companyId AND NOT b.is_deleted
     ORDER BY lower(b.name), b.id`,
    { companyId },
  );
  return rows;
}

async function findBranch(companyId, id, tx = db) {
  const { rows } = await tx.query(
    `SELECT ${BRANCH_COLUMNS} FROM branches b
     WHERE b.id = @id AND b.company_id = @companyId AND NOT b.is_deleted`,
    { companyId, id },
  );
  return rows[0] || null;
}

async function insertBranch(companyId, branch, userId, tx = db) {
  const { rows } = await tx.query(
    `INSERT INTO branches (company_id, name, state, is_active, created_by, updated_by)
     VALUES (@companyId, @name, @state, @isActive, @userId, @userId)
     RETURNING id`,
    {
      companyId,
      userId,
      name: branch.name,
      state: branch.state ?? null,
      isActive: branch.isActive ?? true,
    },
  );
  return rows[0].id;
}

async function updateBranch(companyId, id, branch, userId) {
  const { rowCount } = await db.query(
    `UPDATE branches SET name = @name, state = @state, is_active = @isActive,
       updated_at = now(), updated_by = @userId
     WHERE id = @id AND company_id = @companyId AND NOT is_deleted`,
    {
      companyId,
      id,
      userId,
      name: branch.name,
      state: branch.state ?? null,
      isActive: branch.isActive ?? true,
    },
  );
  return rowCount > 0;
}

async function softDeleteBranch(companyId, id, userId) {
  const { rowCount } = await db.query(
    `UPDATE branches SET is_deleted = true, updated_at = now(), updated_by = @userId
     WHERE id = @id AND company_id = @companyId AND NOT is_deleted`,
    { companyId, id, userId },
  );
  return rowCount > 0;
}

// filters: { branchId? }.
async function listAreas(companyId, { branchId } = {}, tx = db) {
  const params = { companyId };
  let where = "ar.company_id = @companyId AND NOT ar.is_deleted";
  if (branchId) {
    params.branchId = branchId;
    where += " AND ar.branch_id = @branchId";
  }
  const { rows } = await tx.query(
    `SELECT ${AREA_COLUMNS} ${AREA_FROM} WHERE ${where}
     ORDER BY lower(b.name), lower(ar.name), ar.id`,
    params,
  );
  return rows;
}

async function findArea(companyId, id, tx = db) {
  const { rows } = await tx.query(
    `SELECT ${AREA_COLUMNS} ${AREA_FROM}
     WHERE ar.id = @id AND ar.company_id = @companyId AND NOT ar.is_deleted`,
    { companyId, id },
  );
  return rows[0] || null;
}

function areaParams(area) {
  return {
    branchId: area.branchId,
    name: area.name,
    areaType: area.areaType ?? "LOCAL",
    distanceKm: area.distanceKm ?? null,
    isActive: area.isActive ?? true,
  };
}

async function insertArea(companyId, area, userId, tx = db) {
  const { rows } = await tx.query(
    `INSERT INTO areas (company_id, branch_id, name, area_type, distance_km, is_active,
       created_by, updated_by)
     VALUES (@companyId, @branchId, @name, @areaType, @distanceKm, @isActive, @userId, @userId)
     RETURNING id`,
    { ...areaParams(area), companyId, userId },
  );
  return rows[0].id;
}

async function updateArea(companyId, id, area, userId, tx = db) {
  const { rowCount } = await tx.query(
    `UPDATE areas SET branch_id = @branchId, name = @name, area_type = @areaType,
       distance_km = @distanceKm, is_active = @isActive, updated_at = now(), updated_by = @userId
     WHERE id = @id AND company_id = @companyId AND NOT is_deleted`,
    {
      ...areaParams(area), companyId, id, userId,
    },
  );
  return rowCount > 0;
}

async function softDeleteArea(companyId, id, userId, tx = db) {
  await tx.query(
    `UPDATE area_assignments SET is_deleted = true, updated_at = now(), updated_by = @userId
     WHERE area_id = @id AND company_id = @companyId AND NOT is_deleted`,
    { companyId, id, userId },
  );
  const { rowCount } = await tx.query(
    `UPDATE areas SET is_deleted = true, updated_at = now(), updated_by = @userId
     WHERE id = @id AND company_id = @companyId AND NOT is_deleted`,
    { companyId, id, userId },
  );
  return rowCount > 0;
}

// Makes the area's people exactly userIds: removes the others, adds the missing ones.
async function setAreaPeople(companyId, areaId, userIds, userId, tx = db) {
  await tx.query(
    `UPDATE area_assignments SET is_deleted = true, updated_at = now(), updated_by = @userId
     WHERE company_id = @companyId AND area_id = @areaId AND NOT is_deleted
       AND NOT (user_id = ANY(@userIds::int[]))`,
    {
      companyId, areaId, userIds, userId,
    },
  );
  await tx.query(
    `INSERT INTO area_assignments (company_id, area_id, user_id, created_by, updated_by)
     SELECT @companyId, @areaId, x.user_id, @userId, @userId
     FROM unnest(@userIds::int[]) AS x (user_id)
     ON CONFLICT (area_id, user_id) WHERE NOT is_deleted DO NOTHING`,
    {
      companyId, areaId, userIds, userId,
    },
  );
}

// Which clients a sync covers: some areas, some clients, or the whole company.
function syncScope(scope, params) {
  if (scope.areaIds) {
    Object.assign(params, { areaIds: scope.areaIds });
    return "a.area_id = ANY(@areaIds::int[])";
  }
  if (scope.accountIds) {
    Object.assign(params, { accountIds: scope.accountIds });
    return "a.id = ANY(@accountIds::int[])";
  }
  return "TRUE";
}

// Brings AREA account assignments in line with area_assignments for the clients in scope:
// a person covering a client's area is assigned to it; an AREA assignment whose person no
// longer covers the client's area is removed. MANUAL assignments are never touched.
async function syncAreaAssignments(companyId, scope, userId, tx = db) {
  const params = { companyId, userId };
  const inScope = syncScope(scope, params);
  const removed = await tx.query(
    `UPDATE account_assignments x SET is_deleted = true, updated_at = now(), updated_by = @userId
     FROM accounts a
     WHERE a.company_id = x.company_id AND a.id = x.account_id AND ${inScope}
       AND x.company_id = @companyId AND x.source = 'AREA' AND NOT x.is_deleted
       AND NOT EXISTS (
         SELECT 1 FROM area_assignments aa
         WHERE aa.company_id = a.company_id AND aa.area_id = a.area_id
           AND aa.user_id = x.user_id AND NOT aa.is_deleted
           AND NOT a.is_deleted)`,
    params,
  );
  const added = await tx.query(
    `INSERT INTO account_assignments (company_id, account_id, user_id, source,
       created_by, updated_by)
     SELECT a.company_id, a.id, aa.user_id, 'AREA', @userId, @userId
     FROM accounts a
     JOIN area_assignments aa ON aa.company_id = a.company_id AND aa.area_id = a.area_id
       AND NOT aa.is_deleted
     WHERE a.company_id = @companyId AND NOT a.is_deleted AND ${inScope}
     ON CONFLICT (account_id, user_id) WHERE NOT is_deleted DO NOTHING`,
    params,
  );
  return { added: added.rowCount, removed: removed.rowCount };
}

async function summary(companyId) {
  const { rows } = await db.query(
    `SELECT
       (SELECT count(*)::int FROM branches
         WHERE company_id = @companyId AND NOT is_deleted) AS branches,
       (SELECT count(*)::int FROM areas
         WHERE company_id = @companyId AND NOT is_deleted) AS areas,
       (SELECT COALESCE(json_object_agg(area_type, n), '{}'::json) FROM (
          SELECT area_type, count(*)::int AS n FROM areas
          WHERE company_id = @companyId AND NOT is_deleted GROUP BY area_type) t) AS by_type,
       (SELECT count(*)::int FROM areas ar
         WHERE ar.company_id = @companyId AND NOT ar.is_deleted AND NOT EXISTS (
           SELECT 1 FROM area_assignments aa
           WHERE aa.area_id = ar.id AND NOT aa.is_deleted)) AS areas_without_people,
       (SELECT count(*)::int FROM accounts
         WHERE company_id = @companyId AND NOT is_deleted) AS clients,
       (SELECT count(*)::int FROM accounts
         WHERE company_id = @companyId AND NOT is_deleted AND area_id IS NOT NULL)
         AS clients_placed`,
    { companyId },
  );
  return rows[0];
}

module.exports = {
  listBranches,
  findBranch,
  insertBranch,
  updateBranch,
  softDeleteBranch,
  listAreas,
  findArea,
  insertArea,
  updateArea,
  softDeleteArea,
  setAreaPeople,
  syncAreaAssignments,
  summary,
};
