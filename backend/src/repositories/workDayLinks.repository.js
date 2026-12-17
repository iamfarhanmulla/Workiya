const db = require("../config/db");
const { personJson } = require("./workDaySql");

// What hangs off a work day or a visit report: areas covered, companions, reasons for planned
// visits not done, and visit companions. A replace soft-deletes the old set and inserts the
// new one, so history keeps what was there before.

// Active Managers and Employees of the company (except one person), as Person rows.
const PEOPLE_FILTER = `u.company_id = @companyId AND NOT u.is_deleted AND u.is_active
  AND u.role_id IN (SELECT id FROM roles WHERE code IN ('MANAGER', 'EMPLOYEE'))`;

async function listCompanions(companyId, exceptUserId) {
  const { rows } = await db.query(`
    SELECT ${personJson("u.id")} AS person
    FROM users u
    WHERE ${PEOPLE_FILTER} AND u.id <> @exceptUserId
    ORDER BY u.first_name, u.last_name, u.id`, { companyId, exceptUserId });
  return rows.map((row) => row.person);
}

// A person's direct manager ("Reports to") as a Person, or null.
async function managerOf(userId) {
  const { rows } = await db.query(
    `SELECT ${personJson("u.manager_id")} AS person FROM users u WHERE u.id = @userId`,
    { userId },
  );
  return rows[0] ? rows[0].person : null;
}

// The given ids that are active Managers / Employees of the company, other than exceptUserId.
async function validCompanionIds(companyId, ids, exceptUserId) {
  if (ids.length === 0) return [];
  const { rows } = await db.query(`
    SELECT u.id FROM users u
    WHERE ${PEOPLE_FILTER} AND u.id <> @exceptUserId AND u.id = ANY(@ids::int[])`, {
    companyId, ids, exceptUserId,
  });
  return rows.map((row) => row.id);
}

async function validAreaIds(companyId, ids) {
  if (ids.length === 0) return [];
  const { rows } = await db.query(`
    SELECT id FROM areas
    WHERE company_id = @companyId AND NOT is_deleted AND id = ANY(@ids::int[])`, {
    companyId, ids,
  });
  return rows.map((row) => row.id);
}

async function softDeleteLinks(tx, table, companyId, dayId, userId) {
  await tx.query(`
    UPDATE ${table} SET is_deleted = true, updated_at = now(), updated_by = @userId
    WHERE company_id = @companyId AND work_day_id = @dayId AND NOT is_deleted`, {
    companyId, dayId, userId,
  });
}

const LINK_TABLES = Object.freeze({
  areas: { table: "work_day_areas", column: "area_id" },
  companions: { table: "work_day_companions", column: "user_id" },
});

// kind: "areas" | "companions"; ids: already checked to belong to the company.
async function replaceLinks(tx, kind, {
  companyId, dayId, ids, userId,
}) {
  const { table, column } = LINK_TABLES[kind];
  await softDeleteLinks(tx, table, companyId, dayId, userId);
  if (ids.length === 0) return;
  await tx.query(`
    INSERT INTO ${table} (company_id, work_day_id, ${column}, created_by, updated_by)
    SELECT @companyId, @dayId, x.id, @userId, @userId
    FROM unnest(@ids::int[]) AS x (id)`, {
    companyId, dayId, ids, userId,
  });
}

// reasons: [{ activityId, reason }] for planned visits of the day.
async function replaceMissedReasons(tx, {
  companyId, dayId, reasons, userId,
}) {
  await softDeleteLinks(tx, "work_day_missed_visits", companyId, dayId, userId);
  if (reasons.length === 0) return;
  await tx.query(`
    INSERT INTO work_day_missed_visits
      (company_id, work_day_id, activity_id, reason, created_by, updated_by)
    SELECT @companyId, @dayId, r.activity_id, r.reason, @userId, @userId
    FROM jsonb_to_recordset(@rows::jsonb) AS r (activity_id int, reason text)`, {
    companyId,
    dayId,
    userId,
    rows: JSON.stringify(reasons.map((r) => ({ activity_id: r.activityId, reason: r.reason }))),
  });
}

async function insertSubmissionCompanions(tx, {
  companyId, submissionId, ids, userId,
}) {
  if (ids.length === 0) return;
  await tx.query(`
    INSERT INTO submission_companions (company_id, submission_id, user_id, created_by, updated_by)
    SELECT @companyId, @submissionId, x.id, @userId, @userId
    FROM unnest(@ids::int[]) AS x (id)`, {
    companyId, submissionId, ids, userId,
  });
}

module.exports = {
  listCompanions,
  managerOf,
  validCompanionIds,
  validAreaIds,
  replaceLinks,
  replaceMissedReasons,
  insertSubmissionCompanions,
};
