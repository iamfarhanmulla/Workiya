// Deletes the demo people's daily reports (work days) and everything pointing at demo rows,
// inside the caller's transaction, before the visits, areas and people go: their areas,
// companions and reasons, visit companions, and reviewer / unlock pointers on real days
// (cleared, never deleted). params: { companyId, users: [ids], clients: [ids] }.

const DEMO_VISITS = `SELECT id FROM activities WHERE company_id = @companyId
  AND (account_id = ANY(@clients::int[]) OR assigned_to = ANY(@users::int[])
    OR assigned_by = ANY(@users::int[]))`;

const DELETE_AREAS = `
  DELETE FROM work_day_areas
  WHERE company_id = @companyId AND (work_day_id = ANY(@days::int[]) OR area_id IN (
    SELECT id FROM areas WHERE company_id = @companyId AND created_by = ANY(@users::int[])))`;

// Returns the number of work days deleted.
async function removeWorkDays(tx, params) {
  const found = await tx.query(`
    SELECT id FROM work_days
    WHERE company_id = @companyId AND user_id = ANY(@users::int[])`, params);
  const withDays = { ...params, days: found.rows.map((row) => row.id) };
  await tx.query(`
    DELETE FROM work_day_missed_visits
    WHERE company_id = @companyId
      AND (work_day_id = ANY(@days::int[]) OR activity_id IN (${DEMO_VISITS}))`, withDays);
  await tx.query(DELETE_AREAS, withDays);
  await tx.query(`
    DELETE FROM work_day_companions
    WHERE company_id = @companyId
      AND (work_day_id = ANY(@days::int[]) OR user_id = ANY(@users::int[]))`, withDays);
  await tx.query(`
    DELETE FROM submission_companions
    WHERE company_id = @companyId AND (user_id = ANY(@users::int[]) OR submission_id IN (
      SELECT id FROM submissions WHERE company_id = @companyId
        AND (submitted_by = ANY(@users::int[]) OR activity_id IN (${DEMO_VISITS}))))`, params);
  await tx.query(`
    UPDATE work_days SET
      reviewed_by = CASE WHEN reviewed_by = ANY(@users::int[]) THEN NULL ELSE reviewed_by END,
      unlocked_by = CASE WHEN unlocked_by = ANY(@users::int[]) THEN NULL ELSE unlocked_by END,
      updated_at = now()
    WHERE (reviewed_by = ANY(@users::int[]) OR unlocked_by = ANY(@users::int[]))
      AND NOT (id = ANY(@days::int[]))`, withDays);
  const removed = await tx.query("DELETE FROM work_days WHERE id = ANY(@days::int[])", {
    days: withDays.days,
  });
  return removed.rowCount;
}

module.exports = { removeWorkDays };
