const db = require("../config/db");
const { ROLES } = require("../constants/roles");

const PEOPLE = `FROM users u WHERE NOT u.is_deleted
  AND u.role_id NOT IN (SELECT id FROM roles WHERE code = @superAdminCode)`;
const DONE = "FROM activities a WHERE NOT a.is_deleted AND a.status = 'Completed'";
const PENDING_INVITE = "u.invited_at IS NOT NULL AND u.invite_accepted_at IS NULL";
const WORKING_LINK = `EXISTS (SELECT 1 FROM password_reset_codes r WHERE r.user_id = u.id
  AND r.purpose = 'INVITE' AND r.used_at IS NULL AND NOT r.is_deleted AND r.expires_at > now())`;

// The Super Admin dashboard's numbers, across every company. Visits this month are compared
// with the same days of last month.
async function totals() {
  const { rows } = await db.query(
    `
    SELECT
      (SELECT count(*) FROM companies WHERE NOT is_deleted AND is_active)::int AS "activeCompanies",
      (SELECT count(*) FROM companies WHERE NOT is_deleted AND NOT is_active)::int
        AS "inactiveCompanies",
      (SELECT count(*) FROM companies WHERE NOT is_deleted
        AND created_at >= date_trunc('month', now()))::int AS "newCompanies",
      (SELECT count(*) ${PEOPLE})::int AS "users",
      (SELECT count(*) ${PEOPLE} AND u.last_login_at >= now() - interval '7 days')::int
        AS "activeUsers",
      (SELECT count(*) ${DONE} AND a.completed_at >= date_trunc('month', now()))::int
        AS "visitsThisMonth",
      (SELECT count(*) ${DONE}
        AND a.completed_at >= date_trunc('month', now()) - interval '1 month'
        AND a.completed_at < now() - interval '1 month')::int AS "visitsLastMonth",
      (SELECT count(*) ${PEOPLE} AND ${PENDING_INVITE})::int AS "pendingInvites",
      (SELECT count(*) ${PEOPLE} AND ${PENDING_INVITE} AND NOT ${WORKING_LINK})::int
        AS "expiredInvites",
      (SELECT count(*) FROM audit_logs WHERE event_type = 'USER_INVITE_FAILED'
        AND performed_at >= now() - interval '7 days')::int AS "failedEmails"`,
    { superAdminCode: ROLES.SUPER_ADMIN },
  );
  return rows[0];
}

// Completed visits per week (Monday start), the last `weeks` weeks, oldest first, zeros kept.
async function weeklyVisits(weeks = 8) {
  const { rows } = await db.query(`
    SELECT w AS "weekStart", to_char(w, '"W"IW') AS "label", count(a.id)::int AS "visits"
    FROM generate_series(
      date_trunc('week', now()) - make_interval(weeks => @back::int),
      date_trunc('week', now()),
      interval '1 week') AS w
    LEFT JOIN activities a ON NOT a.is_deleted AND a.status = 'Completed'
      AND a.completed_at >= w AND a.completed_at < w + interval '1 week'
    GROUP BY w
    ORDER BY w`, { back: weeks - 1 });
  return rows;
}

module.exports = { totals, weeklyVisits };
