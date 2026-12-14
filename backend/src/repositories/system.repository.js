const db = require("../config/db");

// How long a trivial query takes, in milliseconds (the Health tab's database card).
async function pingMs() {
  const started = process.hrtime.bigint();
  await db.query("SELECT 1", {});
  return Number((process.hrtime.bigint() - started) / 1000000n);
}

// Emails that did not go out: invite / resend emails of people still to join (their latest
// try failed), and password-reset codes that could not be sent (not a cooldown or an unknown
// address), the last 7 days. Newest first.
async function failedEmails(limit = 50) {
  const { rows } = await db.query(`
    WITH latest_invite AS (
      SELECT DISTINCT ON (a.entity_id) a.*
      FROM audit_logs a
      WHERE a.event_type IN ('USER_INVITED', 'USER_INVITE_RESENT') AND a.entity_type = 'User'
        AND a.entity_id ~ '^[0-9]{1,9}$' AND a.performed_at >= now() - interval '7 days'
      ORDER BY a.entity_id, a.performed_at DESC, a.id DESC
    ), failures AS (
      SELECT i.id, i.performed_at, 'INVITE' AS kind, i.entity_id::int AS user_id
      FROM latest_invite i
      WHERE i.new_value->>'emailSent' = 'false'
      UNION ALL
      SELECT a.id, a.performed_at, 'PASSWORD_RESET', a.entity_id::int
      FROM audit_logs a
      WHERE a.event_type = 'AUTH_PASSWORD_RESET_REQUESTED' AND a.entity_id ~ '^[0-9]{1,9}$'
        AND a.new_value->>'sent' = 'false' AND a.new_value->>'reason' IS NULL
        AND a.performed_at >= now() - interval '7 days'
    )
    SELECT f.id, f.performed_at AS "failedAt", f.kind, u.id AS "userId", u.email,
      u.display_name AS "name", c.name AS "companyName"
    FROM failures f
    JOIN users u ON u.id = f.user_id AND NOT u.is_deleted
    LEFT JOIN companies c ON c.id = u.company_id
    WHERE f.kind <> 'INVITE' OR (u.invited_at IS NOT NULL AND u.invite_accepted_at IS NULL)
    ORDER BY f.performed_at DESC
    LIMIT @limit`, { limit });
  return rows;
}

// The Health tab's other numbers: failed emails in 24 hours and the nightly job's last run.
async function healthNumbers() {
  const { rows } = await db.query(`
    SELECT
      (SELECT count(*)::int FROM audit_logs WHERE performed_at >= now() - interval '24 hours'
        AND ((event_type IN ('USER_INVITED', 'USER_INVITE_RESENT')
              AND new_value->>'emailSent' = 'false')
          OR (event_type = 'AUTH_PASSWORD_RESET_REQUESTED' AND new_value->>'sent' = 'false'
              AND new_value->>'reason' IS NULL))) AS "emailsFailed24h",
      (SELECT max(performed_at) FROM audit_logs WHERE event_type = 'MISSED_VISITS_MARKED')
        AS "nightlyLastRun"`, {});
  return rows[0];
}

// Failed sign-ins of the last 7 days per person (unknown addresses together).
async function failedSignIns(limit = 20) {
  const { rows } = await db.query(`
    SELECT u.id AS "userId", COALESCE(u.display_name, 'Unknown address') AS "name",
      u.email, c.name AS "companyName", count(*)::int AS "attempts",
      max(a.performed_at) AS "lastAt",
      (array_agg(a.ip_address ORDER BY a.performed_at DESC))[1] AS "lastIp"
    FROM audit_logs a
    LEFT JOIN users u ON a.entity_id ~ '^[0-9]{1,9}$' AND u.id = a.entity_id::int
    LEFT JOIN companies c ON c.id = u.company_id
    WHERE a.event_type = 'AUTH_LOGIN_FAILED' AND a.performed_at >= now() - interval '7 days'
    GROUP BY u.id, u.display_name, u.email, c.name
    ORDER BY count(*) DESC, max(a.performed_at) DESC
    LIMIT @limit`, { limit });
  return rows;
}

// People locked out after too many wrong passwords, right now.
async function lockedAccounts() {
  const { rows } = await db.query(`
    SELECT u.id AS "userId", u.display_name AS "name", u.email, c.name AS "companyName",
      u.failed_login_count AS "failedCount", u.lockout_end_at AS "lockedUntil"
    FROM users u LEFT JOIN companies c ON c.id = u.company_id
    WHERE NOT u.is_deleted AND u.lockout_end_at > now()
    ORDER BY u.lockout_end_at DESC`, {});
  return rows;
}

// Lets a locked-out person try again now. Returns whether they were locked.
async function unlock(userId, actorId) {
  const { rowCount } = await db.query(`
    UPDATE users SET failed_login_count = 0, lockout_end_at = NULL,
      updated_at = now(), updated_by = @actorId
    WHERE id = @userId AND NOT is_deleted AND lockout_end_at > now()`, { userId, actorId });
  return rowCount > 0;
}

// A person's signed-in browsers (refresh tokens that still work). currentHash: this browser.
async function sessions(userId, currentHash) {
  const { rows } = await db.query(`
    SELECT id, created_at AS "signedInAt", created_by_ip AS "ip", user_agent AS "userAgent",
      is_persistent AS "rememberMe", expires_at AS "expiresAt",
      token_hash = @currentHash AS "current"
    FROM refresh_tokens
    WHERE user_id = @userId AND revoked_at IS NULL AND expires_at > now() AND NOT is_deleted
    ORDER BY created_at DESC`, { userId, currentHash: currentHash ?? "" });
  return rows;
}

// Signs the person out everywhere but this browser. Returns how many sessions ended.
async function revokeOtherSessions(userId, currentHash) {
  const { rowCount } = await db.query(`
    UPDATE refresh_tokens SET revoked_at = now(), revoked_reason = 'SIGNED_OUT_ELSEWHERE',
      updated_at = now(), updated_by = @userId
    WHERE user_id = @userId AND revoked_at IS NULL AND expires_at > now()
      AND token_hash <> @currentHash`, { userId, currentHash: currentHash ?? "" });
  return rowCount;
}

module.exports = {
  pingMs,
  failedEmails,
  healthNumbers,
  failedSignIns,
  lockedAccounts,
  unlock,
  sessions,
  revokeOtherSessions,
};
