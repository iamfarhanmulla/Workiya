const db = require("../config/db");
const { userNameSql } = require("./activity.repository");

// Client change requests (client_change_requests): writing one, reading one or a person's own
// list, and locking one to decide it. q / tx: the caller's transaction or the pool.

// Days a request has waited, in the company's time zone. Needs alias c (companies).
const AGE_DAYS = `((now() AT TIME ZONE c.time_zone)::date
  - (r.created_at AT TIME ZONE c.time_zone)::date)`;

// One request with its client, the people and what the screens count. Aliases: r, a, c.
const REQUEST_SELECT = `
  SELECT r.id, r.company_id, r.request_type, r.account_id, r.requested_by, r.source, r.status,
    r.changes, r.reason, r.removal_reason, r.duplicate_of_account_id, r.duplicate_hint,
    r.decided_by, r.decided_at, r.decision_note, r.applied_fields, r.created_at, r.activity_id,
    ${AGE_DAYS} AS age_days,
    a.name AS client_name, a.list_status, a.is_active, a.client_type_id, a.category_id,
    a.area_id, ct.singular AS client_type_name, cat.name AS category_name,
    ar.name AS area_name, ${userNameSql("rq")} AS requester_name,
    ${userNameSql("dc")} AS decider_name, dup.name AS duplicate_of_name,
    (SELECT count(*)::int FROM activities x
      WHERE x.company_id = r.company_id AND x.account_id = r.account_id AND NOT x.is_deleted
        AND x.status <> 'Cancelled') AS visit_count,
    (SELECT count(*)::int FROM activities x
      WHERE x.company_id = r.company_id AND x.account_id = r.account_id AND NOT x.is_deleted
        AND x.status IN ('Pending', 'InProgress') AND x.due_at >= now()) AS planned_count,
    (SELECT to_char(min(x.due_at AT TIME ZONE c.time_zone), 'YYYY-MM-DD') FROM activities x
      WHERE x.company_id = r.company_id AND x.account_id = r.account_id AND NOT x.is_deleted
        AND x.status IN ('Pending', 'InProgress') AND x.due_at >= now()) AS planned_first
  FROM client_change_requests r
  JOIN companies c ON c.id = r.company_id
  JOIN accounts a ON a.company_id = r.company_id AND a.id = r.account_id
  LEFT JOIN client_types ct ON ct.id = a.client_type_id
  LEFT JOIN client_categories cat ON cat.id = a.category_id
  LEFT JOIN areas ar ON ar.id = a.area_id
  LEFT JOIN users rq ON rq.id = r.requested_by
  LEFT JOIN users dc ON dc.id = r.decided_by
  LEFT JOIN accounts dup ON dup.company_id = r.company_id AND dup.id = r.duplicate_of_account_id`;

const json = (value) => (value === null || value === undefined ? null : JSON.stringify(value));

// values: { companyId, type, accountId, userId, source, changes, reason, removalReason,
// duplicateOfAccountId, duplicateHint, activityId } -> id.
async function insert(tx, values) {
  const { rows } = await tx.query(`
    INSERT INTO client_change_requests (company_id, request_type, account_id, requested_by,
      source, changes, reason, removal_reason, duplicate_of_account_id, duplicate_hint,
      activity_id, created_by, updated_by)
    VALUES (@companyId, @type, @accountId, @userId, @source, @changes::jsonb, @reason,
      @removalReason, @duplicateOfAccountId, @duplicateHint::jsonb, @activityId, @userId,
      @userId)
    RETURNING id`, {
    companyId: values.companyId,
    type: values.type,
    accountId: values.accountId,
    userId: values.userId,
    source: values.source,
    changes: json(values.changes || {}),
    reason: values.reason ?? null,
    removalReason: values.removalReason ?? null,
    duplicateOfAccountId: values.duplicateOfAccountId ?? null,
    duplicateHint: json(values.duplicateHint),
    activityId: values.activityId ?? null,
  });
  return rows[0].id;
}

async function findById(companyId, id, q = db) {
  const { rows } = await q.query(`${REQUEST_SELECT}
    WHERE r.company_id = @companyId AND r.id = @id AND NOT r.is_deleted`, { companyId, id });
  return rows[0] || null;
}

// Locks the request row for a decision: { id, status, request_type, account_id, ... } | null.
async function lock(tx, companyId, id) {
  const { rows } = await tx.query(`
    SELECT id, status, request_type, account_id, requested_by FROM client_change_requests
    WHERE company_id = @companyId AND id = @id AND NOT is_deleted
    FOR UPDATE`, { companyId, id });
  return rows[0] || null;
}

// values: { companyId, id, status, userId, note, appliedFields, duplicateOfAccountId, decided }.
// decided = false for a withdrawal (no decider).
async function setStatus(tx, values) {
  await tx.query(`
    UPDATE client_change_requests SET status = @status,
      decided_by = CASE WHEN @decided THEN @userId::int END,
      decided_at = CASE WHEN @decided THEN now() END,
      decision_note = @note, applied_fields = @appliedFields::jsonb,
      duplicate_of_account_id = COALESCE(@duplicateOfAccountId::int, duplicate_of_account_id),
      updated_at = now(), updated_by = @userId
    WHERE company_id = @companyId AND id = @id`, {
    companyId: values.companyId,
    id: values.id,
    status: values.status,
    userId: values.userId,
    decided: values.decided !== false,
    note: values.note ?? null,
    appliedFields: json(values.appliedFields),
    duplicateOfAccountId: values.duplicateOfAccountId ?? null,
  });
}

function mineWhere(params, filters) {
  const clauses = ["r.company_id = @companyId", "r.requested_by = @userId", "NOT r.is_deleted"];
  if (filters.status && filters.status !== "ALL") {
    Object.assign(params, { status: filters.status });
    clauses.push("r.status = @status");
  }
  return clauses.join(" AND ");
}

// A person's own requests, newest first: { total, rows, counts: [{ status, n }] }.
async function listMine(companyId, userId, filters) {
  const params = {
    companyId, userId, pageSize: filters.pageSize, offset: (filters.page - 1) * filters.pageSize,
  };
  const where = mineWhere(params, filters);
  const [page, total, counts] = await Promise.all([
    db.query(`${REQUEST_SELECT} WHERE ${where}
      ORDER BY r.created_at DESC, r.id DESC LIMIT @pageSize OFFSET @offset`, params),
    db.query(`SELECT count(*)::int AS n FROM client_change_requests r WHERE ${where}`, params),
    db.query(`
      SELECT status, count(*)::int AS n FROM client_change_requests
      WHERE company_id = @companyId AND requested_by = @userId AND NOT is_deleted
      GROUP BY status`, { companyId, userId }),
  ]);
  return { rows: page.rows, total: total.rows[0].n, counts: counts.rows };
}

// The last decided requests of a client, newest first.
async function decidedForAccount(companyId, accountId, limit = 5) {
  const { rows } = await db.query(`${REQUEST_SELECT}
    WHERE r.company_id = @companyId AND r.account_id = @accountId AND NOT r.is_deleted
      AND r.status NOT IN ('PENDING', 'WITHDRAWN')
    ORDER BY r.decided_at DESC NULLS LAST, r.id DESC
    LIMIT @limit`, { companyId, accountId, limit });
  return rows;
}

module.exports = {
  REQUEST_SELECT,
  AGE_DAYS,
  insert,
  findById,
  lock,
  setStatus,
  listMine,
  decidedForAccount,
};
