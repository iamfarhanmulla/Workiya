const db = require("../config/db");

// old_value / new_value are jsonb. audit.service sends JSON text; any other text is stored
// as a JSON string, so an audit row is never lost to a parse error.
function toJsonText(value) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "string") {
    return JSON.stringify(value);
  }
  try {
    JSON.parse(value);
    return value;
  } catch {
    return JSON.stringify(value);
  }
}

// audit_logs is append-only: the database rejects UPDATE, DELETE and TRUNCATE on it.
async function insert(entry) {
  await db.query(`
    INSERT INTO audit_logs
      (event_type, entity_type, entity_id, company_id, performed_by,
       old_value, new_value, ip_address, user_agent, created_by)
    VALUES
      (@eventType, @entityType, @entityId, @companyId, @performedBy,
       @oldValue::jsonb, @newValue::jsonb, @ipAddress, @userAgent, @performedBy)
  `, {
    eventType: entry.eventType,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    companyId: entry.companyId ?? null,
    performedBy: entry.performedBy ?? null,
    oldValue: toJsonText(entry.oldValue),
    newValue: toJsonText(entry.newValue),
    ipAddress: entry.ipAddress ?? null,
    userAgent: entry.userAgent ?? null,
  });
}

// Filters of the Audit log screen; every one is optional. like: an ILIKE pattern for people,
// IPs and events; search: the raw text, matched exactly against the record id.
const SEARCH_WHERE = `
    WHERE (@from::timestamptz IS NULL OR a.performed_at >= @from::timestamptz)
      AND (@to::timestamptz IS NULL OR a.performed_at < @to::timestamptz)
      AND (@companyId::int IS NULL OR a.company_id = @companyId::int)
      AND (@eventTypes::varchar[] IS NULL OR a.event_type = ANY(@eventTypes::varchar[]))
      AND (@like::text IS NULL OR u.display_name ILIKE @like OR u.email ILIKE @like
        OR t.display_name ILIKE @like OR a.ip_address ILIKE @like OR a.event_type ILIKE @like
        OR a.entity_id = @search)`;

const SEARCH_FROM = `
  FROM audit_logs a
  LEFT JOIN users u ON u.id = a.performed_by
  LEFT JOIN roles r ON r.id = u.role_id
  LEFT JOIN companies c ON c.id = a.company_id
  LEFT JOIN users t ON a.entity_type = 'User' AND a.entity_id ~ '^[0-9]{1,9}$'
    AND t.id = a.entity_id::int`;

const SEARCH_COLUMNS = `
  a.id, a.performed_at AS "performedAt", a.event_type AS "eventType",
  a.entity_type AS "entityType", a.entity_id AS "entityId",
  a.company_id AS "companyId", c.name AS "companyName",
  a.performed_by AS "actorId", u.display_name AS "actorName", r.code AS "actorRole",
  t.display_name AS "targetName",
  a.old_value AS "oldValue", a.new_value AS "newValue",
  a.ip_address AS "ipAddress", a.user_agent AS "userAgent"`;

function searchParams(filters) {
  return {
    from: filters.from ?? null,
    to: filters.to ?? null,
    companyId: filters.companyId ?? null,
    eventTypes: filters.eventTypes ?? null,
    like: filters.like ?? null,
    search: filters.search ?? null,
  };
}

// One page of entries, newest first, with the total that match.
async function search(filters, { limit, offset }) {
  const { rows } = await db.query(`
    SELECT ${SEARCH_COLUMNS}, count(*) OVER ()::int AS "total"
    ${SEARCH_FROM}
    ${SEARCH_WHERE}
    ORDER BY a.performed_at DESC, a.id DESC
    LIMIT @limit OFFSET @offset`, { ...searchParams(filters), limit, offset });
  return rows;
}

module.exports = { insert, search };
