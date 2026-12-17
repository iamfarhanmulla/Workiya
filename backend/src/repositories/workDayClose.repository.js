const db = require("../config/db");

// Closes days left open (IN_PROGRESS) whose date is before the company's today: status
// AUTO_CLOSED, ended at work_date + the company's auto-close time (its time zone, never
// before the start). companyId / userId null = every company / person.
// Returns [{ id, company_id, user_id, started_at, start_latitude, start_longitude, km_rule }].
async function closeStale({ companyId = null, userId = null, defaultCloseAt }) {
  const { rows } = await db.query(`
    UPDATE work_days w SET status = 'AUTO_CLOSED', auto_closed = true,
      ended_at = GREATEST(w.started_at, (w.work_date
        + COALESCE(r.auto_close_at, @defaultCloseAt::time)) AT TIME ZONE c.time_zone),
      updated_at = now(), updated_by = NULL
    FROM companies c
    LEFT JOIN attendance_rules r ON r.company_id = c.id AND NOT r.is_deleted
    WHERE c.id = w.company_id AND NOT w.is_deleted AND w.status = 'IN_PROGRESS'
      AND w.work_date < (now() AT TIME ZONE c.time_zone)::date
      AND (@companyId::int IS NULL OR w.company_id = @companyId::int)
      AND (@userId::int IS NULL OR w.user_id = @userId::int)
    RETURNING w.id, w.company_id, w.user_id, w.started_at, w.start_latitude,
      w.start_longitude, COALESCE(r.km_auto, true) AS km_rule`, {
    companyId, userId, defaultCloseAt,
  });
  return rows;
}

// kms: [{ id, km }] of one company's days.
async function setKmAuto(companyId, kms) {
  if (kms.length === 0) return;
  await db.query(`
    UPDATE work_days w SET km_auto = k.km, updated_at = now()
    FROM jsonb_to_recordset(@rows::jsonb) AS k (id int, km numeric)
    WHERE w.id = k.id AND w.company_id = @companyId`, {
    companyId, rows: JSON.stringify(kms),
  });
}

module.exports = { closeStale, setKmAuto };
