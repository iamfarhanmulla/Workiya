const db = require("../config/db");

// Usernames (any case) and emails (citext) are unique within one company, among accounts that
// are not deleted (the ux_users_company_* indexes). Super Admins, who belong to no company,
// are one group of their own (the ux_users_platform_* indexes).
const SAME_COMPANY = `(u.company_id = @companyId::int
  OR (@companyId::int IS NULL AND u.company_id IS NULL))`;

// { usernameTaken, emailTaken } for another live account of the company. username / email
// null: not checked. excludeUserId: the account being edited.
async function findTaken({
  companyId, username, email, excludeUserId,
}) {
  const { rows } = await db.query(`
    SELECT
      coalesce(bool_or(lower(u.username) = lower(@username::text)), false) AS username_taken,
      coalesce(bool_or(u.email = @email::citext), false) AS email_taken
    FROM users u
    WHERE NOT u.is_deleted AND ${SAME_COMPANY}
      AND (@excludeUserId::int IS NULL OR u.id <> @excludeUserId::int)
      AND (lower(u.username) = lower(@username::text) OR u.email = @email::citext)
  `, {
    companyId: companyId ?? null,
    username: username ?? null,
    email: email ?? null,
    excludeUserId: excludeUserId ?? null,
  });
  const row = rows[0] || {};
  return { usernameTaken: row.username_taken === true, emailTaken: row.email_taken === true };
}

module.exports = { findTaken };
