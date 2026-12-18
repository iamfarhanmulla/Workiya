// Shared read helpers of monthly plans (tour programs) for other features (daily reports,
// Team today): the company's plan rules with defaults, and the APPROVED plan days of people.
const db = require("../config/db");
const tourRulesRepository = require("../repositories/tourRules.repository");
const { DEFAULT_TOUR_RULES } = require("../constants/tourRules");

function defaultRules() {
  return { ...DEFAULT_TOUR_RULES, topCategoryIds: [] };
}

// A tour_program_rules row (snake_case) as the API's Rules; null -> the defaults.
function toTourRules(row) {
  if (!row) return defaultRules();
  return {
    approvalRequired: Boolean(row.approval_required),
    sendByDay: Number(row.send_by_day),
    changeMode: row.change_mode,
    createPlannedVisits: Boolean(row.create_planned_visits),
    jointOnManagerPlan: Boolean(row.joint_on_manager_plan),
    autoFillMaxAreas: Number(row.auto_fill_max_areas),
    maxVisitsPerDay: Number(row.max_visits_per_day),
    minVisitsPerDay: Number(row.min_visits_per_day),
    minFieldDays: Number(row.min_field_days),
    minCoveragePct: Number(row.min_coverage_pct),
    topCategoryIds: (row.top_category_ids || []).map(Number),
    flagOffPlan: Boolean(row.flag_off_plan),
    farAreaKm: Number(row.far_area_km),
    activityTypeId: row.activity_type_id ?? null,
  };
}

// The company's Rules (defaults when it never saved any). q: a transaction or the pool.
async function tourRules(companyId, q = db) {
  return toTourRules(await tourRulesRepository.findRules(companyId, q));
}

// APPROVED plan days of the given people between two dates (inclusive, 'YYYY-MM-DD').
// q: anything with query(text, params) (the pool, or a transaction).
// -> [{ user_id, work_date: 'YYYY-MM-DD', day_type_name, area_names: [], client_count }]
async function approvedDaysFor(q, {
  companyId, userIds, dateFrom, dateTo,
}) {
  if (!userIds || userIds.length === 0) return [];
  const { rows } = await q.query(`
    SELECT tp.user_id, to_char(d.work_date, 'YYYY-MM-DD') AS work_date,
      dt.name AS day_type_name,
      COALESCE((SELECT array_agg(ar.name ORDER BY ar.name)
        FROM tour_program_day_areas da
        JOIN areas ar ON ar.id = da.area_id AND ar.company_id = da.company_id
        WHERE da.tour_program_day_id = d.id AND NOT da.is_deleted), '{}') AS area_names,
      (SELECT count(*)::int FROM tour_program_day_clients dc
        WHERE dc.tour_program_day_id = d.id AND NOT dc.is_deleted) AS client_count
    FROM tour_programs tp
    JOIN tour_program_days d ON d.tour_program_id = tp.id AND d.company_id = tp.company_id
      AND NOT d.is_deleted
    JOIN day_types dt ON dt.id = d.day_type_id
    WHERE tp.company_id = @companyId AND NOT tp.is_deleted AND tp.status = 'APPROVED'
      AND tp.user_id = ANY(@userIds::int[])
      AND d.work_date BETWEEN @dateFrom::date AND @dateTo::date
    ORDER BY tp.user_id, d.work_date`, {
    companyId, userIds, dateFrom, dateTo,
  });
  return rows;
}

module.exports = {
  toTourRules, tourRules, approvedDaysFor, defaultRules,
};
