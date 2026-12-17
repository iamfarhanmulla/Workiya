const db = require("../config/db");
const { ROLES } = require("../constants/roles");
const { isPlatformCode, normalizeCompanyCode } = require("../constants/platform");

// company_key is the company code people sign in with.
const PROFILE_COLUMNS = `
  u.id, u.company_id, u.role_id, r.code AS role_code, r.name AS role_name,
  u.username, u.email, u.display_name, u.first_name, u.middle_name, u.last_name,
  u.phone_number, u.status, u.must_change_password, c.name AS company_name,
  c.key AS company_key`;

// The role and company joins behind PROFILE_COLUMNS. Super Admin has no company, so its
// company_name and company_key are null.
const PROFILE_FROM = `users u
    LEFT JOIN roles r ON r.id = u.role_id AND NOT r.is_deleted
    LEFT JOIN companies c ON c.id = u.company_id`;

// An invited account stays out of sign-in and "Forgot password" until the invite is accepted.
const ACTIVE_USER_FILTER = `u.is_active AND NOT u.is_deleted
  AND (u.invited_at IS NULL OR u.invite_accepted_at IS NOT NULL)`;

const LOGIN_COLUMNS = `${PROFILE_COLUMNS},
      u.password_hash, u.password_salt, u.password_iterations,
      u.failed_login_count, u.lockout_end_at`;

// "login" is the username (any case) or the email (users.email is citext). A username match
// wins over another person's email match, then the lowest id, so the answer is stable.
// The casts matter: once @login is text, a plain "u.email = @login" compares as text and turns
// case-sensitive, so the email is compared as citext explicitly.
const LOGIN_MATCH = "(lower(u.username) = lower(@login::text) OR u.email = (@login::text)::citext)";
const LOGIN_ORDER = "ORDER BY (lower(u.username) = lower(@login)) DESC, u.id LIMIT 1";

// Super Admins belong to no company and sign in with the reserved platform code.
async function findPlatformLogin(login) {
  const { rows } = await db.query(`
    SELECT ${LOGIN_COLUMNS}
    FROM ${PROFILE_FROM}
    WHERE u.company_id IS NULL AND r.code = @superAdminCode
      AND ${LOGIN_MATCH} AND ${ACTIVE_USER_FILTER}
    ${LOGIN_ORDER}
  `, { login, superAdminCode: ROLES.SUPER_ADMIN });
  return { companyFound: true, row: rows[0] || null };
}

// One round trip whether or not the company or the person exists: no row means no active
// company has that code; a row without an id means the company has no such active user.
async function findCompanyLogin(companyCode, login) {
  const { rows } = await db.query(`
    SELECT p.*
    FROM companies lc
    LEFT JOIN LATERAL (
      SELECT ${LOGIN_COLUMNS}
      FROM ${PROFILE_FROM}
      WHERE u.company_id = lc.id AND ${LOGIN_MATCH} AND ${ACTIVE_USER_FILTER}
      ${LOGIN_ORDER}
    ) p ON true
    WHERE lower(lc.key) = @companyCode AND lc.is_active AND NOT lc.is_deleted
    ORDER BY lc.id
    LIMIT 1
  `, { companyCode, login });
  if (!rows[0]) return { companyFound: false, row: null };
  return { companyFound: true, row: rows[0].id ? rows[0] : null };
}

// The active person a sign-in (or "Forgot password") names: the company code (trimmed, any
// case; the platform code for a Super Admin) plus their username or email. Returns
// { companyFound, row } so the caller can audit why a sign-in failed without telling anyone.
async function findActiveForLogin(companyCode, login) {
  const typedLogin = typeof login === "string" ? login.trim() : "";
  if (isPlatformCode(companyCode)) return findPlatformLogin(typedLogin);
  return findCompanyLogin(normalizeCompanyCode(companyCode), typedLogin);
}

async function findActiveById(id) {
  const { rows } = await db.query(`
    SELECT ${PROFILE_COLUMNS}
    FROM ${PROFILE_FROM}
    WHERE u.id = @id AND ${ACTIVE_USER_FILTER}
  `, { id });
  return rows[0] || null;
}

// The signed-in user's row with the password columns, for "change password".
async function findActiveWithPasswordById(id) {
  const { rows } = await db.query(`
    SELECT ${PROFILE_COLUMNS},
      u.password_hash, u.password_salt, u.password_iterations
    FROM ${PROFILE_FROM}
    WHERE u.id = @id AND ${ACTIVE_USER_FILTER}
  `, { id });
  return rows[0] || null;
}

// The count and the lock decision are made in one UPDATE on the locked row, so parallel
// wrong-password requests cannot all read the same stale count and skip the lockout. Every
// SET expression reads the row as it was before the UPDATE.
const NEXT_FAILED_COUNT = `CASE
  WHEN lockout_end_at IS NOT NULL AND lockout_end_at <= now() THEN 1
  ELSE failed_login_count + 1
END`;

async function recordFailedLogin(id, { maxFailedLogins, lockoutMinutes }) {
  const { rows } = await db.query(`
    UPDATE users
    SET failed_login_count = ${NEXT_FAILED_COUNT},
        lockout_end_at = CASE
          WHEN ${NEXT_FAILED_COUNT} >= @maxFailedLogins::int
            THEN now() + make_interval(mins => @lockoutMinutes::int)
          WHEN lockout_end_at <= now() THEN NULL
          ELSE lockout_end_at
        END,
        last_failed_login_at = now()
    WHERE id = @id
    RETURNING failed_login_count, lockout_end_at
  `, { id, maxFailedLogins, lockoutMinutes });
  const row = rows[0];
  return {
    failedLoginCount: row ? row.failed_login_count : 0,
    lockoutEndUtc: row && row.lockout_end_at ? new Date(row.lockout_end_at) : null,
  };
}

async function recordSuccessfulLogin(id) {
  await db.query(`
    UPDATE users
    SET failed_login_count = 0,
        lockout_end_at = NULL,
        last_login_at = now()
    WHERE id = @id
  `, { id });
}

async function updatePasswordHash(id, { passwordHash, passwordSalt, passwordIterations }) {
  await db.query(`
    UPDATE users
    SET password_hash = @passwordHash,
        password_salt = @passwordSalt,
        password_iterations = @passwordIterations,
        updated_at = now(),
        updated_by = @id
    WHERE id = @id
  `, {
    id, passwordHash, passwordSalt, passwordIterations,
  });
}

module.exports = {
  findActiveForLogin,
  findActiveById,
  findActiveWithPasswordById,
  recordFailedLogin,
  recordSuccessfulLogin,
  updatePasswordHash,
};
