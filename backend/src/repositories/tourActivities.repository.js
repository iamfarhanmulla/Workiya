// Planned visits (activities, source PLAN) made from approved monthly plan days. Every function
// runs in the caller's transaction (tx). Dates are company-local 'YYYY-MM-DD'.

// Adds a Pending PLAN visit for every client of the given days on or after today that has
// none yet (due 18:00 local). -> ids of the new activities.
async function insertForDays(tx, {
  companyId, dayIds, today, timeZone, activityTypeId, actorId,
}) {
  if (dayIds.length === 0) return [];
  const { rows } = await tx.query(`
    INSERT INTO activities
      (company_id, activity_type_id, account_id, assigned_to, assigned_by, title, status,
       priority, due_at, source, plan_month, tour_program_day_id, created_by, updated_by)
    SELECT d.company_id, @activityTypeId, dc.account_id, tp.user_id, @actorId,
      left('Visit: ' || a.name, 300), 'Pending', 'Medium',
      (d.work_date + time '18:00') AT TIME ZONE @timeZone::text, 'PLAN', tp.plan_month, d.id,
      @actorId, @actorId
    FROM tour_program_days d
    JOIN tour_programs tp ON tp.id = d.tour_program_id AND tp.company_id = d.company_id
    JOIN tour_program_day_clients dc ON dc.tour_program_day_id = d.id AND NOT dc.is_deleted
    JOIN accounts a ON a.id = dc.account_id AND a.company_id = dc.company_id
      AND a.list_status = 'LISTED'
    WHERE d.company_id = @companyId AND d.id = ANY(@dayIds::int[]) AND NOT d.is_deleted
      AND d.work_date >= @today::date
      AND NOT EXISTS (SELECT 1 FROM activities x
        WHERE x.company_id = d.company_id AND x.tour_program_day_id = d.id
          AND x.account_id = dc.account_id AND NOT x.is_deleted AND x.status <> 'Cancelled')
    ORDER BY d.work_date, dc.sort_order
    RETURNING id`, {
    companyId, dayIds, today, timeZone, activityTypeId, actorId,
  });
  return rows.map((row) => row.id);
}

// Cancels Pending visits of the given days whose client is no longer on the day (or whose day
// was cleared). -> ids.
async function cancelRemoved(tx, { companyId, dayIds, actorId }) {
  if (dayIds.length === 0) return [];
  const { rows } = await tx.query(`
    UPDATE activities x SET status = 'Cancelled', updated_at = now(), updated_by = @actorId
    WHERE x.company_id = @companyId AND x.tour_program_day_id = ANY(@dayIds::int[])
      AND x.status = 'Pending' AND NOT x.is_deleted
      AND NOT EXISTS (SELECT 1 FROM tour_program_day_clients dc
        JOIN tour_program_days d ON d.id = dc.tour_program_day_id AND NOT d.is_deleted
        WHERE dc.tour_program_day_id = x.tour_program_day_id AND dc.account_id = x.account_id
          AND NOT dc.is_deleted)
    RETURNING x.id`, { companyId, dayIds, actorId });
  return rows.map((row) => row.id);
}

// One plan only: the person's other Pending PLAN visits of the month (from "Generate plan"),
// due today or later, are cancelled. planMonth = 'YYYY-MM-01'. -> ids.
async function cancelUnlinked(tx, {
  companyId, userId, planMonth, today, timeZone, actorId,
}) {
  const { rows } = await tx.query(`
    UPDATE activities x SET status = 'Cancelled', updated_at = now(), updated_by = @actorId
    WHERE x.company_id = @companyId AND x.assigned_to = @userId AND x.source = 'PLAN'
      AND x.plan_month = @planMonth::date AND x.tour_program_day_id IS NULL
      AND x.status = 'Pending' AND NOT x.is_deleted
      AND (x.due_at AT TIME ZONE @timeZone::text)::date >= @today::date
    RETURNING x.id`, {
    companyId, userId, planMonth, today, timeZone, actorId,
  });
  return rows.map((row) => row.id);
}

module.exports = { insertForDays, cancelRemoved, cancelUnlinked };
