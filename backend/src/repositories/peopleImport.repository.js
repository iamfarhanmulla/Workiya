const db = require("../config/db");
const { companyFilter } = require("../services/tenantScope");

// Queries behind "Import people from Excel" and sending invites in batches.

// Which of these emails are already used in the company (deleted rows ignored), as an email
// or as a username (an imported person's username is their email). Emails and usernames are
// unique per company only. Answers come back lower-cased: { emails, usernames } (Sets).
async function existingIdentities(companyId, emails) {
  if (emails.length === 0) return { emails: new Set(), usernames: new Set() };
  const { rows } = await db.query(`
    SELECT lower(email::text) AS email, lower(username) AS username FROM users
    WHERE company_id = @companyId AND NOT is_deleted
      AND (email = ANY(@emails::citext[]) OR lower(username) = ANY(@lowered::text[]))
  `, { companyId, emails, lowered: emails.map((e) => e.toLowerCase()) });
  const wanted = new Set(emails.map((e) => e.toLowerCase()));
  return {
    emails: new Set(rows.map((r) => r.email).filter((e) => wanted.has(e))),
    usernames: new Set(rows.map((r) => r.username).filter((u) => wanted.has(u))),
  };
}

// Current managers of the company with these emails: lower-cased email -> user id.
async function managersByEmail(companyId, emails) {
  if (emails.length === 0) return new Map();
  const { rows } = await db.query(`
    SELECT lower(u.email::text) AS email, u.id
    FROM users u
    JOIN roles r ON r.id = u.role_id
    WHERE u.company_id = @companyId AND r.code = 'MANAGER' AND NOT u.is_deleted
      AND u.email = ANY(@emails::citext[])
  `, { companyId, emails });
  return new Map(rows.map((r) => [r.email, r.id]));
}

// The company's designations (lower-cased name -> { id, access }) and branches (name -> id).
async function placeLookups(companyId) {
  const [designations, branches] = await Promise.all([
    db.query(`SELECT id, lower(name) AS name, access_role FROM designations
      WHERE company_id = @companyId AND NOT is_deleted`, { companyId }),
    db.query(`SELECT id, lower(name) AS name FROM branches
      WHERE company_id = @companyId AND NOT is_deleted`, { companyId }),
  ]);
  return {
    designations: new Map(designations.rows
      .map((r) => [r.name, { id: r.id, access: r.access_role }])),
    branches: new Map(branches.rows.map((r) => [r.name, r.id])),
  };
}

// Emails sent in the last `hours`: every invite link and reset code is one email.
async function emailsSentSince(hours) {
  const { rows } = await db.query(`
    SELECT count(*)::int AS sent FROM password_reset_codes
    WHERE created_at > now() - make_interval(hours => @hours)
  `, { hours });
  return rows[0].sent;
}

const NOT_SENT = `u.invited_at IS NOT NULL AND u.invite_accepted_at IS NULL AND NOT u.is_deleted
  AND NOT EXISTS (
    SELECT 1 FROM password_reset_codes p WHERE p.user_id = u.id AND p.purpose = 'INVITE'
  )`;

// Invited people whose email has not gone out yet (no link was ever made), oldest first,
// limited to the actor's company (every company for a SUPER_ADMIN).
async function findNotSent(actor, limit) {
  const params = { limit };
  const scope = companyFilter(actor, "u.company_id", params);
  const { rows } = await db.query(`
    SELECT u.id, u.company_id, u.manager_id, u.email, u.username, u.first_name, u.last_name,
      r.code AS role_code, r.name AS role_name, c.name AS company_name, c.key AS company_key
    FROM users u
    JOIN companies c ON c.id = u.company_id
    LEFT JOIN roles r ON r.id = u.role_id
    WHERE ${NOT_SENT} AND ${scope}
    ORDER BY u.id
    LIMIT @limit
  `, params);
  return rows.map((row) => ({
    id: row.id,
    companyId: row.company_id,
    managerId: row.manager_id,
    email: row.email,
    username: row.username,
    firstName: row.first_name,
    lastName: row.last_name,
    roleCode: row.role_code,
    roleName: row.role_name,
    companyName: row.company_name,
    companyCode: row.company_key,
  }));
}

async function countNotSent(actor) {
  const params = {};
  const scope = companyFilter(actor, "u.company_id", params);
  const { rows } = await db.query(
    `SELECT count(*)::int AS total FROM users u WHERE ${NOT_SENT} AND ${scope}`,
    params,
  );
  return rows[0].total;
}

// Removes a link whose email failed, so the person shows as "Not sent yet" again.
async function deleteLinks(userId) {
  await db.query(`
    DELETE FROM password_reset_codes
    WHERE user_id = @userId AND purpose = 'INVITE' AND used_at IS NULL
  `, { userId });
}

module.exports = {
  existingIdentities,
  managersByEmail,
  placeLookups,
  emailsSentSince,
  findNotSent,
  countNotSent,
  deleteLinks,
};
