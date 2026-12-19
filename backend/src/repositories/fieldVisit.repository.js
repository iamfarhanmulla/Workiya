const db = require("../config/db");

// Visits added during the day ("Add a visit"): activities with source FIELD, due now, for the
// person themselves.

// Whether the person already has an open (not done, not cancelled) visit to the client today
// in the company's time zone.
async function openToday(companyId, userId, accountId, q = db) {
  const { rows } = await q.query(`
    SELECT EXISTS (SELECT 1 FROM activities x JOIN companies c ON c.id = x.company_id
      WHERE x.company_id = @companyId AND x.assigned_to = @userId
        AND x.account_id = @accountId AND NOT x.is_deleted
        AND x.status IN ('Pending', 'InProgress')
        AND (x.due_at AT TIME ZONE c.time_zone)::date
          = (now() AT TIME ZONE c.time_zone)::date) AS found`, {
    companyId, userId, accountId,
  });
  return Boolean(rows[0] && rows[0].found);
}

// values: { companyId, accountId, userId, activityTypeId } -> activity id.
async function insert(tx, values) {
  const { rows } = await tx.query(`
    INSERT INTO activities (company_id, activity_type_id, account_id, assigned_to, assigned_by,
      title, status, priority, due_at, source, created_by, updated_by)
    SELECT @companyId, @activityTypeId, a.id, @userId, @userId, left('Visit: ' || a.name, 300),
      'Pending', 'Medium', now(), 'FIELD', @userId, @userId
    FROM accounts a
    WHERE a.company_id = @companyId AND a.id = @accountId
    RETURNING id`, values);
  return rows[0].id;
}

// Whether the person holds an active assignment to the client.
async function isAssigned(companyId, accountId, userId) {
  const { rows } = await db.query(`
    SELECT EXISTS (SELECT 1 FROM account_assignments
      WHERE company_id = @companyId AND account_id = @accountId AND user_id = @userId
        AND NOT is_deleted) AS found`, { companyId, accountId, userId });
  return Boolean(rows[0] && rows[0].found);
}

module.exports = { openToday, insert, isAssigned };
