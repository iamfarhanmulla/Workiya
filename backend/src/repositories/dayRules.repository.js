const db = require("../config/db");
const { BUILT_IN_DAY_TYPES, DEFAULT_TRAVEL_MODES } = require("../constants/dayRules");

// A company's daily report rules, day types and travel modes. tx: the caller's transaction
// (withTransaction) or the pool when omitted.

const RULE_COLUMNS = `week_off, to_char(late_after, 'HH24:MI') AS late_after, full_day_minutes,
  half_day_minutes, to_char(auto_close_at, 'HH24:MI') AS auto_close_at, send_within_days,
  edit_after_send, finish_yesterday_first, location_required, far_visit_meters, km_auto,
  reviewer`;

async function findRules(companyId, tx = db) {
  const { rows } = await tx.query(`
    SELECT ${RULE_COLUMNS} FROM attendance_rules
    WHERE company_id = @companyId AND NOT is_deleted`, { companyId });
  return rows[0] || null;
}

// rules: the full Rules shape (camelCase).
async function saveRules(tx, companyId, rules, userId) {
  await tx.query(`
    INSERT INTO attendance_rules (company_id, week_off, late_after, full_day_minutes,
      half_day_minutes, auto_close_at, send_within_days, edit_after_send,
      finish_yesterday_first, location_required, far_visit_meters, km_auto, reviewer,
      created_by, updated_by)
    VALUES (@companyId, @weekOff::smallint[], @lateAfter::time, @fullDayMinutes,
      @halfDayMinutes, @autoCloseAt::time, @sendWithinDays, @editAfterSend,
      @finishYesterdayFirst, @locationRequired, @farVisitMeters, @kmAuto, @reviewer,
      @userId, @userId)
    ON CONFLICT (company_id) DO UPDATE SET
      week_off = EXCLUDED.week_off, late_after = EXCLUDED.late_after,
      full_day_minutes = EXCLUDED.full_day_minutes,
      half_day_minutes = EXCLUDED.half_day_minutes, auto_close_at = EXCLUDED.auto_close_at,
      send_within_days = EXCLUDED.send_within_days,
      edit_after_send = EXCLUDED.edit_after_send,
      finish_yesterday_first = EXCLUDED.finish_yesterday_first,
      location_required = EXCLUDED.location_required,
      far_visit_meters = EXCLUDED.far_visit_meters, km_auto = EXCLUDED.km_auto,
      reviewer = EXCLUDED.reviewer, is_deleted = false,
      updated_at = now(), updated_by = EXCLUDED.updated_by`, {
    companyId,
    weekOff: rules.weekOff,
    lateAfter: rules.lateAfter,
    fullDayMinutes: rules.fullDayMinutes,
    halfDayMinutes: rules.halfDayMinutes,
    autoCloseAt: rules.autoCloseAt,
    sendWithinDays: rules.sendWithinDays,
    editAfterSend: rules.editAfterSend,
    finishYesterdayFirst: rules.finishYesterdayFirst,
    locationRequired: rules.locationRequired,
    farVisitMeters: rules.farVisitMeters,
    kmAuto: rules.kmAuto,
    reviewer: rules.reviewer,
    userId,
  });
}

// The built-in day types and travel modes, for a company that never had any (new companies;
// the migration seeded the ones that existed then). Deleted rows count as "had some", so a
// company's own choices are never undone. q: a transaction, or the pool when omitted.
async function ensureDefaults(companyId, q = db) {
  const typeRows = JSON.stringify(BUILT_IN_DAY_TYPES.map((t) => ({
    code: t.code,
    name: t.name,
    icon: t.icon,
    counts_as: t.countsAs,
    visits_expected: t.visitsExpected,
    location_needed: t.locationNeeded,
    sort_order: t.sortOrder,
  })));
  await q.query(`
    INSERT INTO day_types (company_id, code, name, icon, counts_as, visits_expected,
      location_needed, sort_order)
    SELECT @companyId, r.code, r.name, r.icon, r.counts_as, r.visits_expected,
      r.location_needed, r.sort_order
    FROM jsonb_to_recordset(@rows::jsonb) AS r (code text, name text, icon text,
      counts_as text, visits_expected boolean, location_needed boolean, sort_order int)
    WHERE NOT EXISTS (SELECT 1 FROM day_types WHERE company_id = @companyId)`, {
    companyId, rows: typeRows,
  });
  await q.query(`
    INSERT INTO travel_modes (company_id, name, sort_order)
    SELECT @companyId, r.name, r.sort_order
    FROM jsonb_to_recordset(@rows::jsonb) AS r (name text, sort_order int)
    WHERE NOT EXISTS (SELECT 1 FROM travel_modes WHERE company_id = @companyId)`, {
    companyId,
    rows: JSON.stringify(DEFAULT_TRAVEL_MODES.map((m) => ({
      name: m.name, sort_order: m.sortOrder,
    }))),
  });
}

const TYPE_COLUMNS = `id, code, name, icon, counts_as, visits_expected, location_needed,
  shown_to_reps, sort_order, is_active`;

async function listDayTypes(companyId, tx = db) {
  const { rows } = await tx.query(`
    SELECT ${TYPE_COLUMNS} FROM day_types
    WHERE company_id = @companyId AND NOT is_deleted
    ORDER BY sort_order, id`, { companyId });
  return rows;
}

async function findDayType(companyId, id) {
  const { rows } = await db.query(`
    SELECT ${TYPE_COLUMNS} FROM day_types
    WHERE company_id = @companyId AND id = @id AND NOT is_deleted`, { companyId, id });
  return rows[0] || null;
}

async function listTravelModes(companyId, tx = db) {
  const { rows } = await tx.query(`
    SELECT id, name, sort_order, is_active FROM travel_modes
    WHERE company_id = @companyId AND NOT is_deleted
    ORDER BY sort_order, id`, { companyId });
  return rows;
}

module.exports = {
  findRules,
  saveRules,
  ensureDefaults,
  listDayTypes,
  findDayType,
  listTravelModes,
};
