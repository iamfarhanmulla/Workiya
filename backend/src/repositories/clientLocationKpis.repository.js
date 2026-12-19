const db = require("../config/db");
const { scopeSql } = require("./clientChangeQueue.repository");
const { metres } = require("./clientLocation.repository");

// The cards of the approvers' Locations tab. scope: clientChangeAccess.queueScope (never
// null here): { exceptUserId } (the whole company) or { teamManagerId, exceptUserId }.

// People whose clients and visits count: the manager and their team, or everyone.
function peopleSql(params, scope, column) {
  if (!scope.teamManagerId) return "TRUE";
  Object.assign(params, { teamManagerId: scope.teamManagerId });
  return `(${column} = @teamManagerId::int OR ${column} IN (
    SELECT user_id FROM user_team(@companyId::int, @teamManagerId::int)))`;
}

// Waiting location requests by kind and how many need a look (they have checks).
async function waiting(companyId, scope) {
  const params = {};
  const where = scopeSql(params, companyId, scope).join(" AND ");
  const { rows } = await db.query(`
    SELECT count(*)::int AS waiting,
      count(*) FILTER (WHERE r.changes->>'kind' = 'FIRST')::int AS first,
      count(*) FILTER (WHERE r.changes->>'kind' = 'MOVE')::int AS move,
      count(*) FILTER (WHERE jsonb_array_length(
        COALESCE(r.changes->'checks', '[]'::jsonb)) > 0)::int AS needs_look
    FROM client_change_requests r
    WHERE ${where} AND r.status = 'PENDING' AND r.request_type = 'LOCATION'`, params);
  return rows[0];
}

// Listed, active clients (assigned to someone in scope) and how many have a saved location.
async function coverage(companyId, scope) {
  const params = { companyId };
  const people = peopleSql(params, scope, "aa.user_id");
  const assigned = scope.teamManagerId ? `AND EXISTS (SELECT 1 FROM account_assignments aa
      WHERE aa.account_id = a.id AND NOT aa.is_deleted AND ${people})` : "";
  const { rows } = await db.query(`
    SELECT count(*)::int AS total,
      count(*) FILTER (WHERE a.latitude IS NOT NULL AND a.longitude IS NOT NULL)::int AS tagged
    FROM accounts a
    WHERE a.company_id = @companyId AND NOT a.is_deleted AND a.is_active
      AND a.list_status = 'LISTED' ${assigned}`, params);
  return rows[0];
}

// Check-ins this month (company time zone) by people in scope that were farther than
// farMeters from the client's saved location.
async function farVisitsThisMonth(companyId, scope, farMeters) {
  const params = { companyId, farMeters };
  const people = peopleSql(params, scope, "s.submitted_by");
  const { rows } = await db.query(`
    SELECT count(*)::int AS n
    FROM submissions s
    JOIN companies c ON c.id = s.company_id
    JOIN activities a ON a.id = s.activity_id AND a.company_id = s.company_id
    JOIN accounts acc ON acc.id = a.account_id
    WHERE s.company_id = @companyId AND NOT s.is_deleted AND ${people}
      AND s.check_in_latitude IS NOT NULL AND acc.latitude IS NOT NULL
      AND date_trunc('month', COALESCE(s.check_in_at, s.submitted_at) AT TIME ZONE c.time_zone)
        = date_trunc('month', now() AT TIME ZONE c.time_zone)
      AND ${metres("s.check_in_latitude", "s.check_in_longitude", "acc.latitude", "acc.longitude")}
        > @farMeters`, params);
  return rows[0].n;
}

// -> { waiting, first, move, needs_look, total, tagged, far_visits }.
async function locationKpis(companyId, scope, farMeters) {
  const [queued, clients, far] = await Promise.all([
    waiting(companyId, scope),
    coverage(companyId, scope),
    farVisitsThisMonth(companyId, scope, farMeters),
  ]);
  return { ...queued, ...clients, far_visits: far };
}

module.exports = { locationKpis };
