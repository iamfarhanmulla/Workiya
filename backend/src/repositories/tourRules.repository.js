const db = require("../config/db");

// A company's monthly plan rules (tour_program_rules), and the lists the rules point at.
// q: the caller's transaction (withTransaction) or the pool when omitted.

const RULE_COLUMNS = `approval_required, send_by_day, change_mode, create_planned_visits,
  joint_on_manager_plan, auto_fill_max_areas, max_visits_per_day, min_visits_per_day,
  min_field_days, min_coverage_pct, top_category_ids, flag_off_plan, far_area_km,
  activity_type_id`;

async function findRules(companyId, q = db) {
  const { rows } = await q.query(`
    SELECT ${RULE_COLUMNS} FROM tour_program_rules
    WHERE company_id = @companyId AND NOT is_deleted`, { companyId });
  return rows[0] || null;
}

// rules: the full Rules shape (camelCase).
async function saveRules(tx, companyId, rules, userId) {
  await tx.query(`
    INSERT INTO tour_program_rules (company_id, approval_required, send_by_day, change_mode,
      create_planned_visits, joint_on_manager_plan, auto_fill_max_areas, max_visits_per_day,
      min_visits_per_day, min_field_days, min_coverage_pct, top_category_ids, flag_off_plan,
      far_area_km, activity_type_id, created_by, updated_by)
    VALUES (@companyId, @approvalRequired, @sendByDay, @changeMode, @createPlannedVisits,
      @jointOnManagerPlan, @autoFillMaxAreas, @maxVisitsPerDay, @minVisitsPerDay,
      @minFieldDays, @minCoveragePct, @topCategoryIds::int[], @flagOffPlan, @farAreaKm,
      @activityTypeId, @userId, @userId)
    ON CONFLICT (company_id) DO UPDATE SET
      approval_required = EXCLUDED.approval_required, send_by_day = EXCLUDED.send_by_day,
      change_mode = EXCLUDED.change_mode,
      create_planned_visits = EXCLUDED.create_planned_visits,
      joint_on_manager_plan = EXCLUDED.joint_on_manager_plan,
      auto_fill_max_areas = EXCLUDED.auto_fill_max_areas,
      max_visits_per_day = EXCLUDED.max_visits_per_day,
      min_visits_per_day = EXCLUDED.min_visits_per_day,
      min_field_days = EXCLUDED.min_field_days, min_coverage_pct = EXCLUDED.min_coverage_pct,
      top_category_ids = EXCLUDED.top_category_ids, flag_off_plan = EXCLUDED.flag_off_plan,
      far_area_km = EXCLUDED.far_area_km, activity_type_id = EXCLUDED.activity_type_id,
      is_deleted = false, updated_at = now(), updated_by = EXCLUDED.updated_by`, {
    companyId,
    approvalRequired: rules.approvalRequired,
    sendByDay: rules.sendByDay,
    changeMode: rules.changeMode,
    createPlannedVisits: rules.createPlannedVisits,
    jointOnManagerPlan: rules.jointOnManagerPlan,
    autoFillMaxAreas: rules.autoFillMaxAreas,
    maxVisitsPerDay: rules.maxVisitsPerDay,
    minVisitsPerDay: rules.minVisitsPerDay,
    minFieldDays: rules.minFieldDays,
    minCoveragePct: rules.minCoveragePct,
    topCategoryIds: rules.topCategoryIds,
    flagOffPlan: rules.flagOffPlan,
    farAreaKm: rules.farAreaKm,
    activityTypeId: rules.activityTypeId ?? null,
    userId,
  });
}

// Client categories of the company with their client type, for "top categories".
async function listCategories(companyId) {
  const { rows } = await db.query(`
    SELECT cat.id, cat.name, ct.code AS type_code, ct.singular AS type_singular,
      ct.plural AS type_plural
    FROM client_categories cat
    JOIN client_types ct ON ct.id = cat.client_type_id AND ct.company_id = cat.company_id
    WHERE cat.company_id = @companyId AND NOT cat.is_deleted AND NOT ct.is_deleted
    ORDER BY ct.sort_order, ct.singular, cat.sort_order, cat.name, cat.id`, { companyId });
  return rows;
}

async function listActivityTypes(companyId) {
  const { rows } = await db.query(`
    SELECT id, name FROM activity_types
    WHERE company_id = @companyId AND is_active AND NOT is_deleted
    ORDER BY id`, { companyId });
  return rows;
}

module.exports = {
  findRules, saveRules, listCategories, listActivityTypes,
};
