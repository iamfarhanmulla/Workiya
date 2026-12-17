const db = require("../config/db");
const { personJson } = require("./workDaySql");

// The audit entries of one work day since it started, oldest first, with the person who acted.
async function auditEntries(companyId, dayId, since) {
  const { rows } = await db.query(`
    SELECT l.event_type, l.performed_at, l.old_value, l.new_value,
      ${personJson("l.performed_by")} AS by_json
    FROM audit_logs l
    WHERE l.entity_type = 'WorkDay' AND l.entity_id = @dayId AND l.company_id = @companyId
      AND l.performed_at >= @since
    ORDER BY l.performed_at, l.id`, { companyId, dayId: String(dayId), since });
  return rows;
}

module.exports = { auditEntries };
