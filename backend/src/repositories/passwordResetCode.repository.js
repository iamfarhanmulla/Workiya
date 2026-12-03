const db = require("../config/db");

const LIVE_FILTER = "used_at IS NULL AND NOT is_deleted";

// Whether the user asked for a code of this purpose in the last `seconds` (used, retired or
// not), for the resend cooldown. Times are the database's own, like expires_at.
async function requestedWithin(userId, purpose, seconds) {
  const { rows } = await db.query(`
    SELECT EXISTS (
      SELECT 1 FROM password_reset_codes
      WHERE user_id = @userId AND purpose = @purpose
        AND created_at > now() - make_interval(secs => @seconds)
    ) AS recent
  `, { userId, purpose, seconds });
  return Boolean(rows[0] && rows[0].recent);
}

// Retires every older code of the user for this purpose and stores the new one, inside the
// caller's transaction, so only the newest emailed code can ever work. entry.validMinutes sets
// the expiry.
async function replaceIn(tx, entry) {
  await tx.query(`
      UPDATE password_reset_codes
      SET is_deleted = true, updated_at = now()
      WHERE user_id = @userId AND purpose = @purpose AND ${LIVE_FILTER}
    `, { userId: entry.userId, purpose: entry.purpose });
  const { rows } = await tx.query(`
      INSERT INTO password_reset_codes
        (user_id, company_id, purpose, code_hash, expires_at, requested_ip, user_agent, created_by)
      VALUES
        (@userId, @companyId, @purpose, @codeHash, now() + make_interval(mins => @validMinutes),
         @ip, @userAgent, @createdBy)
      RETURNING id
    `, {
    userId: entry.userId,
    companyId: entry.companyId,
    purpose: entry.purpose,
    codeHash: entry.codeHash,
    validMinutes: entry.validMinutes,
    ip: entry.ip,
    userAgent: entry.userAgent,
    createdBy: entry.createdBy,
  });
  return rows[0].id;
}

async function replace(entry) {
  return db.withTransaction((tx) => replaceIn(tx, entry));
}

// The code the user may still enter: newest, unused, not expired, tries left.
async function findLive(userId, purpose, maxAttempts) {
  const { rows } = await db.query(`
    SELECT id, code_hash, attempt_count
    FROM password_reset_codes
    WHERE user_id = @userId AND purpose = @purpose AND ${LIVE_FILTER}
      AND expires_at > now() AND attempt_count < @maxAttempts
    ORDER BY created_at DESC, id DESC
    LIMIT 1
  `, { userId, purpose, maxAttempts });
  return rows[0] || null;
}

async function recordFailedAttempt(id) {
  const { rows } = await db.query(`
    UPDATE password_reset_codes
    SET attempt_count = attempt_count + 1, updated_at = now()
    WHERE id = @id
    RETURNING attempt_count
  `, { id });
  return rows[0] ? rows[0].attempt_count : null;
}

// Marks the code used inside the caller's transaction. False when another request used it
// first, so a code can never reset a password twice.
async function consume(tx, id) {
  const { rowCount } = await tx.query(`
    UPDATE password_reset_codes
    SET used_at = now(), updated_at = now()
    WHERE id = @id AND ${LIVE_FILTER} AND expires_at > now()
  `, { id });
  return rowCount > 0;
}

module.exports = {
  requestedWithin, replace, replaceIn, findLive, recordFailedAttempt, consume,
};
