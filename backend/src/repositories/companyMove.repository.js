const db = require("../config/db");

// The person's current company, or null when there is no such (live) user.
async function currentCompany(userId, tx = db) {
  const { rows } = await tx.query(
    `SELECT u.company_id AS "companyId", c.name AS "companyName",
       COALESCE(NULLIF(u.display_name, ''), concat_ws(' ', u.first_name, u.last_name)) AS "name"
     FROM users u JOIN companies c ON c.id = u.company_id
     WHERE u.id = @userId AND NOT u.is_deleted`,
    { userId },
  );
  return rows[0] ?? null;
}

// Rows that tie the person to their company. Deleted rows count too: the database keeps
// them linked to the company, so they block a move just the same.
async function workCounts(userId, tx = db) {
  const { rows } = await tx.query(
    `SELECT
       (SELECT count(*) FROM account_assignments WHERE user_id = @userId) AS "clients",
       (SELECT count(*) FROM activities WHERE assigned_to = @userId) AS "activities",
       (SELECT count(*) FROM submissions WHERE submitted_by = @userId) AS "submissions",
       (SELECT count(*) FROM area_assignments WHERE user_id = @userId) AS "areas",
       (SELECT count(*) FROM users WHERE manager_id = @userId AND NOT is_deleted) AS "team"`,
    { userId },
  );
  return rows[0];
}

// True when the user exists (not deleted) in the company.
async function isInCompany(userId, companyId, tx = db) {
  const { rowCount } = await tx.query(
    "SELECT 1 FROM users WHERE id = @userId AND company_id = @companyId AND NOT is_deleted",
    { userId, companyId },
  );
  return rowCount > 0;
}

module.exports = { currentCompany, workCounts, isInCompany };
