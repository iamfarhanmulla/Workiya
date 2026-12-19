const db = require("../config/db");
const { userNameSql } = require("./activity.repository");

// Client locations with approval: the visit a location is tagged in, what an approver sees
// next to a new spot (earlier check-ins, the nearest other client) and saving a location on
// the client. q / tx: the caller's transaction or the pool.

// Metres between two (latitude, longitude) SQL expressions.
const metres = (lat1, lng1, lat2, lng2) => `ST_DistanceSphere(
  ST_MakePoint(${lng1}::float8, ${lat1}::float8), ST_MakePoint(${lng2}::float8, ${lat2}::float8))`;

// Check-ins at a client (all people), newest first. Needs @companyId and @accountId.
const CHECK_INS = `
  SELECT s.check_in_latitude AS latitude, s.check_in_longitude AS longitude,
    COALESCE(s.check_in_at, s.submitted_at) AS at, s.activity_id, s.submitted_by
  FROM submissions s
  JOIN activities a ON a.id = s.activity_id AND a.company_id = s.company_id
  WHERE s.company_id = @companyId AND a.account_id = @accountId AND NOT s.is_deleted
    AND s.check_in_latitude IS NOT NULL AND s.check_in_longitude IS NOT NULL`;

// The visit a location is tagged in: { id, account_id, assigned_to, status, done_today }.
async function findVisit(companyId, activityId) {
  const { rows } = await db.query(`
    SELECT a.id, a.account_id, a.assigned_to, a.status,
      (a.status = 'Completed' AND (a.completed_at AT TIME ZONE c.time_zone)::date
        = (now() AT TIME ZONE c.time_zone)::date) AS done_today
    FROM activities a JOIN companies c ON c.id = a.company_id
    WHERE a.company_id = @companyId AND a.id = @activityId AND NOT a.is_deleted`, {
    companyId, activityId,
  });
  return rows[0] || null;
}

// The client's waiting LOCATION request: { id, requested_by, kind } | null.
async function pendingFor(companyId, accountId, q = db) {
  const { rows } = await q.query(`
    SELECT id, requested_by, changes->>'kind' AS kind FROM client_change_requests
    WHERE company_id = @companyId AND account_id = @accountId AND request_type = 'LOCATION'
      AND status = 'PENDING' AND NOT is_deleted
    LIMIT 1`, { companyId, accountId });
  return rows[0] || null;
}

// Earlier check-ins at the client (not of the tagging visit) against a new spot:
// { with_gps, near, max_near, last3_near (null without check-ins) }.
async function evidence(companyId, spot) {
  const { rows } = await db.query(`
    WITH ci AS (
      SELECT at, ${metres("latitude", "longitude", "@latitude", "@longitude")} AS d
      FROM (${CHECK_INS} AND a.id <> @activityId) x
    ), last3 AS (SELECT d FROM ci ORDER BY at DESC LIMIT 3)
    SELECT (SELECT count(*)::int FROM ci) AS with_gps,
      (SELECT count(*)::int FROM ci WHERE d <= @nearM) AS near,
      (SELECT round(max(d))::int FROM ci WHERE d <= @nearM) AS max_near,
      (SELECT bool_and(d <= @nearM) FROM last3) AS last3_near`, {
    companyId,
    accountId: spot.accountId,
    activityId: spot.activityId,
    latitude: spot.latitude,
    longitude: spot.longitude,
    nearM: spot.nearM,
  });
  return rows[0];
}

// The nearest other listed client with a saved location: { id, name, distance_m } | null.
async function nearestClient(companyId, spot) {
  const { rows } = await db.query(`
    SELECT a.id, a.name,
      round(${metres("a.latitude", "a.longitude", "@latitude", "@longitude")})::int AS distance_m
    FROM accounts a
    WHERE a.company_id = @companyId AND a.id <> @accountId AND NOT a.is_deleted
      AND a.list_status = 'LISTED' AND a.latitude IS NOT NULL AND a.longitude IS NOT NULL
    ORDER BY distance_m, a.id
    LIMIT 1`, {
    companyId, accountId: spot.accountId, latitude: spot.latitude, longitude: spot.longitude,
  });
  return rows[0] || null;
}

// Recent check-ins at the client, newest first: [{ latitude, longitude, at, by_name }].
async function recentCheckIns(companyId, accountId, limit) {
  const { rows } = await db.query(`
    SELECT x.latitude, x.longitude, x.at, ${userNameSql("u")} AS by_name
    FROM (${CHECK_INS}) x
    LEFT JOIN users u ON u.id = x.submitted_by
    ORDER BY x.at DESC
    LIMIT @limit`, { companyId, accountId, limit });
  return rows;
}

// Saves a location (and the address when given) on the client; history keeps the old row.
async function saveLocation(tx, { companyId, accountId, userId }, place) {
  const withAddress = place.address !== undefined && place.address !== null;
  await tx.query(`
    UPDATE accounts SET latitude = @latitude, longitude = @longitude,
      address = CASE WHEN @withAddress THEN @address ELSE address END,
      updated_at = now(), updated_by = @userId
    WHERE company_id = @companyId AND id = @accountId AND NOT is_deleted`, {
    companyId,
    accountId,
    userId,
    latitude: place.latitude,
    longitude: place.longitude,
    withAddress,
    address: withAddress ? place.address : null,
  });
}

// A first location saved without approval: approved at once, by nobody (the rules).
async function markSaved(tx, { companyId, id, userId }) {
  await tx.query(`
    UPDATE client_change_requests SET status = 'APPROVED', decided_by = NULL, decided_at = now(),
      applied_fields = '["latitude", "longitude"]'::jsonb, updated_at = now(),
      updated_by = @userId
    WHERE company_id = @companyId AND id = @id`, { companyId, id, userId });
}

module.exports = {
  findVisit,
  pendingFor,
  evidence,
  nearestClient,
  recentCheckIns,
  saveLocation,
  markSaved,
  metres,
};
