const db = require("../config/db");
const { personJson } = require("./workDaySql");
const { userNameSql } = require("./activity.repository");

// People whose day a reviewer follows, and the people lists of attendance. scopeSql filters
// u.id (dayAccess.othersSql); its values are already in params.

const PEOPLE = `u.company_id = @companyId AND NOT u.is_deleted AND u.is_active
  AND u.role_id IN (SELECT id FROM roles WHERE code IN ('MANAGER', 'EMPLOYEE'))
  AND (@branchId::int IS NULL OR u.branch_id = @branchId::int)`;

const VISIT_ON_DATE = `s.company_id = u.company_id AND s.submitted_by = u.id AND NOT s.is_deleted
  AND (COALESCE(s.check_in_at, s.submitted_at) AT TIME ZONE c.time_zone)::date = @date::date`;

const TEAM_TODAY = `
  SELECT u.id AS user_id, ${personJson("u.id")} AS user_json,
    w.id AS day_id, w.status, w.started_at, w.start_latitude, w.start_longitude,
    w.start_accuracy_m, w.start_address, w.ended_at, w.auto_closed,
    dt.name AS dt_name, dt.counts_as AS dt_counts_as, dt.visits_expected AS dt_visits_expected,
    COALESCE(vd.done, 0) AS visits_done, COALESCE(pl.planned, 0) AS planned,
    la.at AS last_at, la.client_name AS last_client, la.area_name AS last_area,
    la.latitude AS last_latitude,
    la.longitude AS last_longitude, COALESCE(cmp.names, '{}') AS companion_names
  FROM users u
  JOIN companies c ON c.id = u.company_id
  LEFT JOIN work_days w ON w.company_id = u.company_id AND w.user_id = u.id
    AND w.work_date = @date::date AND NOT w.is_deleted
  LEFT JOIN day_types dt ON dt.id = w.day_type_id
  LEFT JOIN LATERAL (SELECT count(DISTINCT s.activity_id)::int AS done
    FROM submissions s WHERE ${VISIT_ON_DATE}) vd ON TRUE
  LEFT JOIN LATERAL (SELECT count(*)::int AS planned FROM activities a
    WHERE a.company_id = u.company_id AND a.assigned_to = u.id AND a.source = 'PLAN'
      AND NOT a.is_deleted AND a.status <> 'Cancelled'
      AND (a.due_at AT TIME ZONE c.time_zone)::date = @date::date) pl ON TRUE
  LEFT JOIN LATERAL (SELECT COALESCE(s.check_in_at, s.submitted_at) AS at,
      acc.name AS client_name, ar.name AS area_name, s.check_in_latitude AS latitude,
      s.check_in_longitude AS longitude
    FROM submissions s
    JOIN activities a ON a.id = s.activity_id AND a.company_id = s.company_id
    LEFT JOIN accounts acc ON acc.id = a.account_id
    LEFT JOIN areas ar ON ar.id = acc.area_id
    WHERE ${VISIT_ON_DATE}
    ORDER BY COALESCE(s.check_in_at, s.submitted_at) DESC LIMIT 1) la ON TRUE
  LEFT JOIN LATERAL (SELECT array_agg(${userNameSql("cu")} ORDER BY wc.id) AS names
    FROM work_day_companions wc JOIN users cu ON cu.id = wc.user_id
    WHERE wc.work_day_id = w.id AND NOT wc.is_deleted) cmp ON TRUE`;

// filters: { companyId, date, branchId, scopeSql }.
async function teamOnDate(params, filters) {
  const { rows } = await db.query(`${TEAM_TODAY}
    WHERE ${PEOPLE} AND ${filters.scopeSql}
    ORDER BY u.first_name, u.last_name, u.id`, {
    ...params, companyId: filters.companyId, date: filters.date, branchId: filters.branchId ?? null,
  });
  return rows;
}

// The people of an attendance sheet, as Person objects with their id.
async function people(params, filters) {
  const { rows } = await db.query(`
    SELECT u.id AS user_id, ${personJson("u.id")} AS user_json
    FROM users u
    WHERE ${PEOPLE} AND ${filters.scopeSql}
    ORDER BY u.first_name, u.last_name, u.id`, {
    ...params, companyId: filters.companyId, branchId: filters.branchId ?? null,
  });
  return rows;
}

// The work days of some people between two dates, with what attendance needs.
async function daysBetween(companyId, userIds, from, to) {
  if (userIds.length === 0) return [];
  const { rows } = await db.query(`
    SELECT w.id, w.user_id, to_char(w.work_date, 'YYYY-MM-DD') AS work_date, w.status,
      w.started_at, w.ended_at, w.submitted_at, w.unlocked_at,
      dt.name AS dt_name, dt.counts_as AS dt_counts_as
    FROM work_days w
    JOIN day_types dt ON dt.id = w.day_type_id
    WHERE w.company_id = @companyId AND NOT w.is_deleted AND w.user_id = ANY(@userIds::int[])
      AND w.work_date BETWEEN @from::date AND @to::date`, {
    companyId, userIds, from, to,
  });
  return rows;
}

// When attendance starts counting a missing day as absent: the company's first work day
// (null: it has none yet) and each person's join date, as local dates 'YYYY-MM-DD'.
// Returns { trackingStart, joinedOn: Map(userId -> date) }.
async function countingStarts(companyId, userIds) {
  const { rows } = await db.query(`
    SELECT u.id AS user_id,
      to_char((u.created_at AT TIME ZONE c.time_zone)::date, 'YYYY-MM-DD') AS joined_on,
      (SELECT to_char(min(w.work_date), 'YYYY-MM-DD') FROM work_days w
        WHERE w.company_id = c.id AND NOT w.is_deleted) AS tracking_start
    FROM companies c
    LEFT JOIN users u ON u.company_id = c.id AND u.id = ANY(@userIds::int[])
    WHERE c.id = @companyId`, { companyId, userIds });
  return {
    trackingStart: rows[0]?.tracking_start ?? null,
    joinedOn: new Map(rows.filter((r) => r.user_id !== null && r.user_id !== undefined)
      .map((r) => [r.user_id, r.joined_on])),
  };
}

module.exports = {
  teamOnDate, people, daysBetween, countingStarts,
};
