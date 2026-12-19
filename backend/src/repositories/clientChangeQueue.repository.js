const db = require("../config/db");
const { userNameSql, likePattern } = require("./activity.repository");
const { REQUEST_SELECT, AGE_DAYS } = require("./clientChangeRequest.repository");

// The approvers' list of client change requests: rows, counts by type and the cards on top.
// scope: { exceptUserId, teamManagerId? } from clientChangeAccess.queueScope (never null here).

const DONE = "('APPROVED', 'PARTLY_APPROVED', 'REJECTED', 'MERGED')";
const HAS_HINT = "jsonb_array_length(COALESCE(r.duplicate_hint, '[]'::jsonb)) > 0";

function scopeSql(params, companyId, scope) {
  Object.assign(params, { companyId, exceptUserId: scope.exceptUserId });
  const clauses = [
    "r.company_id = @companyId", "NOT r.is_deleted", "r.requested_by <> @exceptUserId",
  ];
  if (scope.teamManagerId) {
    Object.assign(params, { teamManagerId: scope.teamManagerId });
    clauses.push(`r.requested_by IN (SELECT user_id FROM user_team(@companyId::int,
      @teamManagerId::int))`);
  }
  return clauses;
}

function statusSql(status) {
  if (status === "DONE") return `r.status IN ${DONE}`;
  if (status === "ALL") return "TRUE";
  return "r.status = @status";
}

// filters: { status, type?, userId?, clientTypeId?, areaId?, duplicatesOnly?, search? }.
// withType = false leaves out the type filter (for the counts by type).
function filterSql(params, companyId, scope, filters, withType = true) {
  const clauses = scopeSql(params, companyId, scope);
  Object.assign(params, { status: filters.status });
  clauses.push(statusSql(filters.status));
  const optional = [
    ["type", "r.request_type = @type", withType],
    ["kind", "r.changes->>'kind' = @kind", withType],
    ["userId", "r.requested_by = @userId", true],
    ["clientTypeId", "a.client_type_id = @clientTypeId", true],
    ["areaId", "a.area_id = @areaId", true],
  ];
  optional.forEach(([key, sql, on]) => {
    if (on && filters[key]) {
      Object.assign(params, { [key]: filters[key] });
      clauses.push(sql);
    }
  });
  if (filters.duplicatesOnly) clauses.push(HAS_HINT);
  if (filters.search) {
    Object.assign(params, { search: likePattern(filters.search) });
    clauses.push(`(a.name ILIKE @search OR ${userNameSql("rq")} ILIKE @search)`);
  }
  return clauses.join(" AND ");
}

const COUNT_FROM = `FROM client_change_requests r
  JOIN accounts a ON a.company_id = r.company_id AND a.id = r.account_id
  LEFT JOIN users rq ON rq.id = r.requested_by`;

// -> { rows, total, byType: [{ request_type, n }] }.
async function list(companyId, scope, filters) {
  const params = { pageSize: filters.pageSize, offset: (filters.page - 1) * filters.pageSize };
  const where = filterSql(params, companyId, scope, filters);
  const typeParams = {};
  const typeWhere = filterSql(typeParams, companyId, scope, filters, false);
  const [page, total, byType] = await Promise.all([
    db.query(`${REQUEST_SELECT} WHERE ${where}
      ORDER BY r.created_at DESC, r.id DESC LIMIT @pageSize OFFSET @offset`, params),
    db.query(`SELECT count(*)::int AS n ${COUNT_FROM} WHERE ${where}`, params),
    db.query(`SELECT r.request_type, count(*)::int AS n ${COUNT_FROM} WHERE ${typeWhere}
      GROUP BY r.request_type`, typeParams),
  ]);
  return { rows: page.rows, total: total.rows[0].n, byType: byType.rows };
}

// The cards: waiting (by type), waiting over N days, the oldest wait and whose requests they
// are, possible duplicates, and this month's decisions (company time zone).
async function kpis(companyId, scope, oldAfterDays) {
  const params = { oldAfterDays };
  const where = scopeSql(params, companyId, scope).join(" AND ");
  const { rows } = await db.query(`
    WITH waiting AS (
      SELECT r.request_type, ${AGE_DAYS} AS age_days, ${HAS_HINT} AS hinted,
        ${userNameSql("rq")} AS requester_name
      FROM client_change_requests r
      JOIN companies c ON c.id = r.company_id
      LEFT JOIN users rq ON rq.id = r.requested_by
      WHERE ${where} AND r.status = 'PENDING'
    ), oldest AS (SELECT max(age_days) AS days FROM waiting)
    SELECT
      (SELECT count(*)::int FROM waiting) AS waiting,
      (SELECT COALESCE(json_object_agg(request_type, n), '{}'::json) FROM (
        SELECT request_type, count(*)::int AS n FROM waiting GROUP BY request_type) t) AS by_type,
      (SELECT count(*)::int FROM waiting WHERE age_days > @oldAfterDays) AS over_days,
      (SELECT days FROM oldest) AS oldest_days,
      (SELECT COALESCE(array_agg(DISTINCT requester_name), '{}') FROM waiting
        WHERE age_days = (SELECT days FROM oldest)) AS oldest_names,
      (SELECT count(*)::int FROM waiting WHERE hinted) AS duplicates,
      (SELECT count(*)::int FROM client_change_requests r JOIN companies c ON c.id = r.company_id
        WHERE ${where} AND r.status IN ('APPROVED', 'PARTLY_APPROVED', 'MERGED')
          AND date_trunc('month', r.decided_at AT TIME ZONE c.time_zone)
            = date_trunc('month', now() AT TIME ZONE c.time_zone)) AS approved_month,
      (SELECT count(*)::int FROM client_change_requests r JOIN companies c ON c.id = r.company_id
        WHERE ${where} AND r.status = 'REJECTED'
          AND date_trunc('month', r.decided_at AT TIME ZONE c.time_zone)
            = date_trunc('month', now() AT TIME ZONE c.time_zone)) AS rejected_month`, params);
  return rows[0];
}

// Waiting requests the person decides (the nav badge).
async function pendingCount(companyId, scope) {
  const params = {};
  const where = scopeSql(params, companyId, scope).join(" AND ");
  const { rows } = await db.query(`
    SELECT count(*)::int AS n FROM client_change_requests r
    WHERE ${where} AND r.status = 'PENDING'`, params);
  return rows[0].n;
}

module.exports = {
  list, kpis, pendingCount, scopeSql,
};
