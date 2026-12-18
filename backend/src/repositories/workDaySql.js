// SQL pieces shared by the work day repositories. Every piece is code-defined text; values are
// always bound as named parameters. Aliases: w = work_days, c = companies, dt = day_types.
const { userNameSql } = require("./activity.repository");

// A users row as the API's Person: { id, name, designation, branch, phone } (NULL when the id
// is NULL).
function personJson(idExpr) {
  return `(SELECT json_build_object('id', p.id, 'name', ${userNameSql("p")},
      'designation', pd.name, 'branch', pb.name, 'phone', p.phone_number)
    FROM users p
    LEFT JOIN designations pd ON pd.id = p.designation_id
    LEFT JOIN branches pb ON pb.id = p.branch_id
    WHERE p.id = ${idExpr})`;
}

// Visits of a day: the person's reports whose local date (check-in, else sent) is the day.
const VISIT_OF_DAY = `s.company_id = w.company_id AND s.submitted_by = w.user_id
  AND NOT s.is_deleted
  AND (COALESCE(s.check_in_at, s.submitted_at) AT TIME ZONE c.time_zone)::date = w.work_date`;

// Planned visits of a day: the person's PLAN visits due that local date, not cancelled.
const PLANNED_OF_DAY = `a.company_id = w.company_id AND a.assigned_to = w.user_id
  AND a.source = 'PLAN' AND NOT a.is_deleted AND a.status <> 'Cancelled'
  AND (a.due_at AT TIME ZONE c.time_zone)::date = w.work_date`;

const IS_PLAN_OF_DAY = `(a.source = 'PLAN'
  AND (a.due_at AT TIME ZONE c.time_zone)::date = w.work_date)`;

// The person's APPROVED monthly plan (tour program) of the day's month. Alias tp.
const APPROVED_PLAN = `tp.company_id = w.company_id AND tp.user_id = w.user_id
  AND tp.plan_month = date_trunc('month', w.work_date)::date
  AND tp.status = 'APPROVED' AND NOT tp.is_deleted`;

// Metres between a visit's check-in and its client's saved location (NULL when unknown).
const VISIT_DISTANCE = `CASE WHEN s.check_in_latitude IS NOT NULL AND acc.latitude IS NOT NULL
  THEN ST_DistanceSphere(
    ST_MakePoint(s.check_in_longitude::float8, s.check_in_latitude::float8),
    ST_MakePoint(acc.longitude::float8, acc.latitude::float8)) END`;

// Needs @farMeters.
const IS_FAR = `COALESCE(${VISIT_DISTANCE} > @farMeters, false)`;

const VISIT_JOINS = `FROM submissions s
  JOIN activities a ON a.id = s.activity_id AND a.company_id = s.company_id
  LEFT JOIN accounts acc ON acc.id = a.account_id`;

// The tables every day query starts from.
const DAY_FROM = `FROM work_days w
  JOIN companies c ON c.id = w.company_id
  JOIN users u ON u.id = w.user_id
  JOIN day_types dt ON dt.id = w.day_type_id`;

// Done visits (by client type), planned visits and far visits of the day. Needs @farMeters.
const DAY_STATS = `
  LEFT JOIN travel_modes tm ON tm.id = w.travel_mode_id
  LEFT JOIN LATERAL (
    SELECT COALESCE(sum(t.count), 0)::int AS done,
      COALESCE(sum(t.planned), 0)::int AS done_planned,
      COALESCE(sum(t.far), 0)::int AS far_count,
      COALESCE(json_agg(json_build_object('code', t.code, 'singular', t.singular,
        'plural', t.plural, 'count', t.count) ORDER BY t.sort_order, t.singular), '[]')
        AS by_type
    FROM (
      SELECT ct.code, ct.singular, ct.plural, min(ct.sort_order) AS sort_order,
        count(DISTINCT s.activity_id)::int AS count,
        count(DISTINCT s.activity_id) FILTER (WHERE ${IS_PLAN_OF_DAY})::int AS planned,
        count(DISTINCT s.activity_id) FILTER (WHERE ${IS_FAR})::int AS far
      ${VISIT_JOINS}
      LEFT JOIN client_types ct ON ct.id = acc.client_type_id
      WHERE ${VISIT_OF_DAY}
      GROUP BY ct.code, ct.singular, ct.plural
    ) t
  ) vs ON TRUE
  LEFT JOIN LATERAL (
    SELECT count(*)::int AS planned,
      count(*) FILTER (WHERE a.status = 'Completed')::int AS planned_done
    FROM activities a
    WHERE ${PLANNED_OF_DAY}
  ) pl ON TRUE
  LEFT JOIN LATERAL (
    SELECT true AS approved, tpd.id AS day_id, tdt.name AS day_type,
      COALESCE((SELECT array_agg(ar.name ORDER BY ar.name)
        FROM tour_program_day_areas da JOIN areas ar ON ar.id = da.area_id
        WHERE da.tour_program_day_id = tpd.id AND NOT da.is_deleted), '{}') AS areas,
      (SELECT count(*)::int FROM tour_program_day_clients dc
        WHERE dc.tour_program_day_id = tpd.id AND NOT dc.is_deleted) AS clients
    FROM tour_programs tp
    LEFT JOIN tour_program_days tpd ON tpd.tour_program_id = tp.id
      AND tpd.work_date = w.work_date AND NOT tpd.is_deleted
    LEFT JOIN day_types tdt ON tdt.id = tpd.day_type_id
    WHERE ${APPROVED_PLAN}
    LIMIT 1
  ) tpl ON TRUE`;

const AREAS_JSON = `COALESCE((SELECT json_agg(json_build_object('id', ar.id, 'name', ar.name)
    ORDER BY ar.name)
  FROM work_day_areas wa JOIN areas ar ON ar.id = wa.area_id
  WHERE wa.work_day_id = w.id AND NOT wa.is_deleted), '[]')`;

const COMPANIONS_JSON = `COALESCE((SELECT json_agg(${personJson("wc.user_id")} ORDER BY wc.id)
  FROM work_day_companions wc
  WHERE wc.work_day_id = w.id AND NOT wc.is_deleted), '[]')`;

const DAY_COLUMNS = `
  w.id, w.company_id, w.user_id, to_char(w.work_date, 'YYYY-MM-DD') AS work_date, w.status,
  w.day_type_id, w.travel_mode_id, tm.name AS travel_mode_name,
  w.started_at, w.start_latitude, w.start_longitude, w.start_accuracy_m, w.start_address,
  w.ended_at, w.end_latitude, w.end_longitude, w.end_accuracy_m, w.end_address,
  w.auto_closed, w.km_auto, w.km_reported, w.stay, w.highlight, w.meeting_note,
  w.leave_reason, w.note, w.submitted_at, w.reviewed_at, w.review_note, w.reviewed_by,
  w.unlocked_by, w.unlocked_at, w.off_plan_reason, c.time_zone,
  ${personJson("w.user_id")} AS user_json,
  ${personJson("w.reviewed_by")} AS reviewer_json,
  ${personJson("w.unlocked_by")} AS unlocker_json,
  ${personJson("u.manager_id")} AS manager_json,
  dt.code AS dt_code, dt.name AS dt_name, dt.icon AS dt_icon, dt.counts_as AS dt_counts_as,
  dt.visits_expected AS dt_visits_expected, dt.location_needed AS dt_location_needed,
  dt.shown_to_reps AS dt_shown_to_reps, dt.sort_order AS dt_sort_order,
  ${AREAS_JSON} AS areas_json, ${COMPANIONS_JSON} AS companions_json,
  vs.done, vs.done_planned, vs.far_count, vs.by_type, pl.planned, pl.planned_done,
  COALESCE(tpl.approved, false) AS tp_approved, tpl.day_id AS tp_day_id,
  tpl.day_type AS tp_day_type, tpl.areas AS tp_areas, tpl.clients AS tp_clients`;

// A day with something to check (the SQL twin of services/dayFlags.js). Needs @farMeters,
// @lateAfter ("HH:MM") and @flagOffPlan (the company's tour program rule).
const FLAGGED = `(w.auto_closed
  OR (w.km_reported IS NOT NULL AND w.km_auto IS NOT NULL AND w.km_reported <> w.km_auto)
  OR (dt.counts_as = 'PRESENT'
    AND date_trunc('minute', w.started_at AT TIME ZONE c.time_zone)::time > @lateAfter::time)
  OR (w.submitted_at IS NOT NULL
    AND (w.submitted_at AT TIME ZONE c.time_zone)::date > w.work_date)
  OR (dt.visits_expected AND EXISTS (SELECT 1 FROM activities a
    WHERE ${PLANNED_OF_DAY} AND a.status <> 'Completed'))
  OR EXISTS (SELECT 1 ${VISIT_JOINS} WHERE ${VISIT_OF_DAY} AND ${IS_FAR})
  OR (@flagOffPlan::boolean AND EXISTS (SELECT 1 FROM tour_programs tp WHERE ${APPROVED_PLAN})
    AND EXISTS (SELECT 1 ${VISIT_JOINS} WHERE ${VISIT_OF_DAY} AND NOT ${IS_PLAN_OF_DAY})))`;

module.exports = {
  personJson,
  VISIT_OF_DAY,
  PLANNED_OF_DAY,
  IS_PLAN_OF_DAY,
  APPROVED_PLAN,
  VISIT_DISTANCE,
  IS_FAR,
  VISIT_JOINS,
  DAY_FROM,
  DAY_STATS,
  DAY_COLUMNS,
  FLAGGED,
};
