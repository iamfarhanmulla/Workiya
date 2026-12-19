const db = require("../config/db");
const {
  personJson, VISIT_OF_DAY, PLANNED_OF_DAY, IS_PLAN_OF_DAY, VISIT_DISTANCE, IS_FAR,
} = require("./workDaySql");

// Visits of a work day: the reports the person sent that day and the planned visits of the
// day. There is no foreign key from a report to a day; both are matched by person and local
// date (workDaySql VISIT_OF_DAY / PLANNED_OF_DAY).

const DAY_JOIN = "FROM work_days w JOIN companies c ON c.id = w.company_id";
const ONE_DAY = "w.id = @dayId AND w.company_id = @companyId";

// Needs aliases a (the visit) and acc (its client). location_request: a location tagged
// during this visit (the latest).
const CLIENT_COLUMNS = `acc.id AS client_id, acc.name AS client_name,
  ct.singular AS client_type, cc.name AS client_category, ar.name AS area_name,
  acc.list_status AS client_list_status,
  (acc.latitude IS NOT NULL AND acc.longitude IS NOT NULL) AS has_saved_location,
  (SELECT json_build_object('id', r.id, 'kind', r.changes->>'kind', 'status', r.status)
    FROM client_change_requests r
    WHERE r.company_id = a.company_id AND r.activity_id = a.id
      AND r.request_type = 'LOCATION' AND NOT r.is_deleted
    ORDER BY r.id DESC LIMIT 1) AS location_request`;

const CLIENT_JOINS = `LEFT JOIN client_types ct ON ct.id = acc.client_type_id
  LEFT JOIN client_categories cc ON cc.id = acc.category_id
  LEFT JOIN areas ar ON ar.id = acc.area_id`;

const DONE_VISITS = `
  SELECT s.id AS submission_id, a.id AS activity_id,
    COALESCE(s.check_in_at, s.submitted_at) AS at, ${CLIENT_COLUMNS},
    CASE WHEN s.check_in_at IS NOT NULL AND s.check_out_at IS NOT NULL
      THEN round(extract(epoch FROM s.check_out_at - s.check_in_at) / 60)::int END AS minutes,
    s.check_in_latitude, s.check_in_longitude,
    round(${VISIT_DISTANCE})::int AS distance_m, ${IS_FAR} AS far,
    ${IS_PLAN_OF_DAY} AS planned, true AS done, left(s.notes, 200) AS outcome,
    NULL::text AS reason,
    COALESCE((SELECT json_agg(${personJson("sc.user_id")} ORDER BY sc.id)
      FROM submission_companions sc
      WHERE sc.submission_id = s.id AND NOT sc.is_deleted), '[]') AS companions
  ${DAY_JOIN}
  JOIN submissions s ON ${VISIT_OF_DAY}
  JOIN activities a ON a.id = s.activity_id AND a.company_id = s.company_id
  LEFT JOIN accounts acc ON acc.id = a.account_id
  ${CLIENT_JOINS}
  WHERE ${ONE_DAY}`;

const PLANNED_NOT_DONE = `
  SELECT NULL::int AS submission_id, a.id AS activity_id, NULL::timestamptz AS at,
    ${CLIENT_COLUMNS}, NULL::int AS minutes, NULL::numeric AS check_in_latitude,
    NULL::numeric AS check_in_longitude, NULL::int AS distance_m, false AS far,
    true AS planned, false AS done, NULL::text AS outcome, mv.reason, '[]'::json AS companions
  ${DAY_JOIN}
  JOIN activities a ON ${PLANNED_OF_DAY}
  LEFT JOIN accounts acc ON acc.id = a.account_id
  ${CLIENT_JOINS}
  LEFT JOIN work_day_missed_visits mv ON mv.work_day_id = w.id AND mv.activity_id = a.id
    AND NOT mv.is_deleted
  WHERE ${ONE_DAY} AND a.status <> 'Completed'`;

// Every visit of the day: done ones in time order, then planned ones not done.
async function visitList(companyId, dayId, farMeters) {
  const { rows } = await db.query(`
    SELECT * FROM (${DONE_VISITS} UNION ALL ${PLANNED_NOT_DONE}) v
    ORDER BY v.done DESC, v.at, v.client_name, v.activity_id`, { companyId, dayId, farMeters });
  return rows;
}

// Planned visits of the day that are not done (for "why not" reasons).
async function plannedNotDone(companyId, dayId, tx = db) {
  const { rows } = await tx.query(`
    SELECT a.id AS activity_id, acc.name AS client_name
    ${DAY_JOIN}
    JOIN activities a ON ${PLANNED_OF_DAY}
    LEFT JOIN accounts acc ON acc.id = a.account_id
    WHERE ${ONE_DAY} AND a.status <> 'Completed'
    ORDER BY a.id`, { companyId, dayId });
  return rows;
}

// Check-in points of the days' visits, for the worked-out km: [{ day_id, at, latitude,
// longitude }].
async function checkInPoints(companyId, dayIds, tx = db) {
  if (dayIds.length === 0) return [];
  const { rows } = await tx.query(`
    SELECT w.id AS day_id, s.check_in_at AS at,
      s.check_in_latitude AS latitude, s.check_in_longitude AS longitude
    ${DAY_JOIN}
    JOIN submissions s ON ${VISIT_OF_DAY}
    WHERE w.company_id = @companyId AND w.id = ANY(@dayIds::int[])
      AND s.check_in_latitude IS NOT NULL AND s.check_in_longitude IS NOT NULL
    ORDER BY w.id, s.check_in_at`, { companyId, dayIds });
  return rows;
}

// Today's plan of a person: planned visits by client type and their areas.
async function planSummary(companyId, userId, date) {
  const { rows } = await db.query(`
    SELECT ct.code, COALESCE(ct.plural, 'Others') AS plural, count(*)::int AS count,
      array_remove(array_agg(DISTINCT ar.name), NULL) AS areas
    FROM activities a
    JOIN companies c ON c.id = a.company_id
    LEFT JOIN accounts acc ON acc.id = a.account_id
    LEFT JOIN client_types ct ON ct.id = acc.client_type_id
    LEFT JOIN areas ar ON ar.id = acc.area_id
    WHERE a.company_id = @companyId AND a.assigned_to = @userId AND a.source = 'PLAN'
      AND NOT a.is_deleted AND a.status <> 'Cancelled'
      AND (a.due_at AT TIME ZONE c.time_zone)::date = @date::date
    GROUP BY ct.code, ct.plural, ct.sort_order
    ORDER BY ct.sort_order NULLS LAST, plural`, { companyId, userId, date });
  return rows;
}

// Check-in points of a person's visits on a local date (km so far, before the day ends).
async function pointsOn(companyId, userId, date) {
  const { rows } = await db.query(`
    SELECT s.check_in_at AS at, s.check_in_latitude AS latitude,
      s.check_in_longitude AS longitude
    FROM submissions s
    JOIN companies c ON c.id = s.company_id
    WHERE s.company_id = @companyId AND s.submitted_by = @userId AND NOT s.is_deleted
      AND s.check_in_latitude IS NOT NULL
      AND (COALESCE(s.check_in_at, s.submitted_at) AT TIME ZONE c.time_zone)::date = @date::date
    ORDER BY s.check_in_at`, { companyId, userId, date });
  return rows;
}

module.exports = {
  visitList, plannedNotDone, checkInPoints, planSummary, pointsOn,
};
