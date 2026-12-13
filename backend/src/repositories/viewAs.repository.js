const db = require("../config/db");
const { ROLES } = require("../constants/roles");

// The company's first Company Admin who can sign in (joined, active), for "View as admin".
async function findJoinedAdmin(companyId) {
  const { rows } = await db.query(`
    SELECT u.id, u.role_id AS "roleId", u.display_name AS "name", c.name AS "companyName"
    FROM users u
    JOIN roles r ON r.id = u.role_id AND r.code = @adminCode
    JOIN companies c ON c.id = u.company_id AND NOT c.is_deleted
    WHERE u.company_id = @companyId AND NOT u.is_deleted AND u.is_active
      AND (u.invited_at IS NULL OR u.invite_accepted_at IS NOT NULL)
    ORDER BY u.id
    LIMIT 1`, { companyId, adminCode: ROLES.ADMIN });
  return rows[0] || null;
}

module.exports = { findJoinedAdmin };
