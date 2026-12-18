const db = require("../config/db");
const { personJson } = require("./workDaySql");

// Monthly plans (tour_programs) and their days. Reads are set-based (many programs at once)
// so the reviewer list costs a few queries for the whole team. q: a transaction or the pool.

const PROGRAM_COLUMNS = `tp.id, tp.company_id, tp.user_id,
  to_char(tp.plan_month, 'YYYY-MM') AS month, tp.status, tp.submitted_at,
  to_char((tp.submitted_at AT TIME ZONE c.time_zone)::date, 'YYYY-MM-DD') AS submitted_date,
  tp.review_opened_at, tp.reviewed_by, tp.reviewed_at, tp.review_note,
  ${personJson("tp.reviewed_by")} AS reviewer_json`;

const PROGRAM_FROM = "FROM tour_programs tp JOIN companies c ON c.id = tp.company_id";

async function findById(companyId, id, q = db) {
  const { rows } = await q.query(`SELECT ${PROGRAM_COLUMNS} ${PROGRAM_FROM}
    WHERE tp.company_id = @companyId AND tp.id = @id AND NOT tp.is_deleted`, { companyId, id });
  return rows[0] || null;
}

// Programs of the given people for one month (planMonth = 'YYYY-MM-01').
async function findForMonth(companyId, planMonth, userIds, q = db) {
  if (userIds.length === 0) return [];
  const { rows } = await q.query(`SELECT ${PROGRAM_COLUMNS} ${PROGRAM_FROM}
    WHERE tp.company_id = @companyId AND tp.plan_month = @planMonth::date
      AND tp.user_id = ANY(@userIds::int[]) AND NOT tp.is_deleted`, {
    companyId, planMonth, userIds,
  });
  return rows;
}

// Locks the program row for a change; null when it does not exist.
async function lockById(tx, companyId, id) {
  const { rows } = await tx.query(`
    SELECT id, user_id, status, review_opened_at, to_char(plan_month, 'YYYY-MM') AS month
    FROM tour_programs
    WHERE company_id = @companyId AND id = @id AND NOT is_deleted
    FOR UPDATE`, { companyId, id });
  return rows[0] || null;
}

const DAY_COLUMNS = `d.id, d.tour_program_id, to_char(d.work_date, 'YYYY-MM-DD') AS work_date,
  d.day_type_id, d.joint_user_id, d.note, ${personJson("d.joint_user_id")} AS joint_json,
  dt.code AS dt_code, dt.name AS dt_name, dt.icon AS dt_icon, dt.counts_as AS dt_counts_as,
  dt.visits_expected AS dt_visits_expected, dt.location_needed AS dt_location_needed,
  dt.shown_to_reps AS dt_shown_to_reps, dt.sort_order AS dt_sort_order,
  COALESCE((SELECT json_agg(json_build_object('id', ar.id, 'name', ar.name)
      ORDER BY ar.name, ar.id)
    FROM tour_program_day_areas da
    JOIN areas ar ON ar.id = da.area_id AND ar.company_id = da.company_id
    WHERE da.tour_program_day_id = d.id AND NOT da.is_deleted), '[]') AS areas,
  COALESCE((SELECT array_agg(dc.account_id ORDER BY dc.sort_order, dc.id)
    FROM tour_program_day_clients dc
    WHERE dc.tour_program_day_id = d.id AND NOT dc.is_deleted), '{}') AS account_ids,
  (SELECT count(*)::int FROM activities x
    WHERE x.company_id = d.company_id AND x.tour_program_day_id = d.id
      AND x.status = 'Completed' AND NOT x.is_deleted) AS done`;

async function findDays(companyId, programIds, q = db) {
  if (programIds.length === 0) return [];
  const { rows } = await q.query(`
    SELECT ${DAY_COLUMNS}
    FROM tour_program_days d
    JOIN day_types dt ON dt.id = d.day_type_id
    WHERE d.company_id = @companyId AND d.tour_program_id = ANY(@programIds::int[])
      AND NOT d.is_deleted
    ORDER BY d.tour_program_id, d.work_date`, { companyId, programIds });
  return rows;
}

// The not-deleted day of a program on a date (id only), locked for a change.
async function lockDay(tx, companyId, programId, date) {
  const { rows } = await tx.query(`
    SELECT id FROM tour_program_days
    WHERE company_id = @companyId AND tour_program_id = @programId
      AND work_date = @date::date AND NOT is_deleted
    FOR UPDATE`, { companyId, programId, date });
  return rows[0] || null;
}

// Planned visits and done share of one month's programs (last month line).
// -> [{ user_id, visits, linked, completed }]
async function monthStats(companyId, planMonth, userIds) {
  if (userIds.length === 0) return [];
  const { rows } = await db.query(`
    SELECT tp.user_id,
      (SELECT count(*)::int FROM tour_program_day_clients dc
        JOIN tour_program_days d ON d.id = dc.tour_program_day_id AND NOT d.is_deleted
        WHERE d.tour_program_id = tp.id AND NOT dc.is_deleted) AS visits,
      (SELECT count(*)::int FROM activities x
        JOIN tour_program_days d ON d.id = x.tour_program_day_id
        WHERE d.tour_program_id = tp.id AND x.company_id = tp.company_id
          AND NOT x.is_deleted AND x.status <> 'Cancelled') AS linked,
      (SELECT count(*)::int FROM activities x
        JOIN tour_program_days d ON d.id = x.tour_program_day_id
        WHERE d.tour_program_id = tp.id AND x.company_id = tp.company_id
          AND NOT x.is_deleted AND x.status = 'Completed') AS completed
    FROM tour_programs tp
    WHERE tp.company_id = @companyId AND tp.plan_month = @planMonth::date
      AND tp.user_id = ANY(@userIds::int[]) AND NOT tp.is_deleted`, {
    companyId, planMonth, userIds,
  });
  return rows;
}

// Ids of a program's days (not deleted).
async function dayIdsOf(q, companyId, programId) {
  const { rows } = await q.query(`
    SELECT id FROM tour_program_days
    WHERE company_id = @companyId AND tour_program_id = @programId AND NOT is_deleted`, {
    companyId, programId,
  });
  return rows.map((row) => row.id);
}

module.exports = {
  findById, findForMonth, lockById, findDays, lockDay, monthStats, dayIdsOf,
};
