const { MARK } = require("./load");
const { removeWorkDays } = require("./removeWorkDays");
const { removeTourPrograms } = require("./removeTourPrograms");
const { removeClientChanges } = require("./removeClientChanges");

// Deletes a company's demo data inside the caller's transaction: users tagged DEMO_DATA in
// users.remarks and clients tagged in accounts.notes (also the ones the old
// seed-demo-reports.js made), with everything attached to them. Branches and areas the
// seeder made are recognised by created_by = a demo user and are only deleted while no real
// client, area or person uses them. Real rows are never deleted; the only real rows touched
// are pointers at a demo user that would block the delete (a "Reports to" or a reviewer),
// which are cleared.
const DEMO_VISIT_TYPE = "DEMO_VISIT";

async function ids(tx, sql, params) {
  const { rows } = await tx.query(sql, params);
  return rows.map((row) => row.id);
}

async function deleteVisits(tx, params) {
  const visits = await ids(tx, `
    SELECT id FROM activities
    WHERE company_id = @companyId AND (account_id = ANY(@clients::int[])
      OR assigned_to = ANY(@users::int[]) OR assigned_by = ANY(@users::int[]))`, params);
  const reports = await tx.query(`
    DELETE FROM submissions
    WHERE company_id = @companyId
      AND (activity_id = ANY(@visits::int[]) OR submitted_by = ANY(@users::int[]))`, {
    ...params, visits,
  });
  await tx.query(`
    UPDATE submissions SET reviewed_by = NULL, updated_at = now()
    WHERE reviewed_by = ANY(@users::int[])`, params);
  await tx.query("DELETE FROM activities WHERE id = ANY(@visits::int[])", { visits });
  return { visits: visits.length, reports: reports.rowCount };
}

async function deleteTerritory(tx, params) {
  const areas = await ids(tx, `
    SELECT ar.id FROM areas ar
    WHERE ar.company_id = @companyId AND ar.created_by = ANY(@users::int[])
      AND NOT EXISTS (SELECT 1 FROM accounts a
        WHERE a.company_id = ar.company_id AND a.area_id = ar.id
          AND NOT (a.id = ANY(@clients::int[])))`, params);
  await tx.query(`
    DELETE FROM area_assignments
    WHERE company_id = @companyId
      AND (area_id = ANY(@areas::int[]) OR user_id = ANY(@users::int[]))`, { ...params, areas });
  return areas;
}

async function deletePeople(tx, params) {
  await tx.query(`
    UPDATE users SET manager_id = NULL, updated_at = now()
    WHERE manager_id = ANY(@users::int[]) AND NOT (id = ANY(@users::int[]))`, params);
  await tx.query("DELETE FROM refresh_tokens WHERE user_id = ANY(@users::int[])", params);
  await tx.query("DELETE FROM password_reset_codes WHERE user_id = ANY(@users::int[])", params);
  await tx.query(
    "DELETE FROM announcement_dismissals WHERE user_id = ANY(@users::int[])",
    params,
  );
  const removed = await tx.query("DELETE FROM users WHERE id = ANY(@users::int[])", params);
  return removed.rowCount;
}

async function deleteBranchesAndType(tx, params, areas) {
  await tx.query("DELETE FROM areas WHERE id = ANY(@areas::int[])", { areas });
  await tx.query(`
    DELETE FROM branches b
    WHERE b.company_id = @companyId AND b.created_by = ANY(@users::int[])
      AND NOT EXISTS (SELECT 1 FROM areas ar WHERE ar.branch_id = b.id)
      AND NOT EXISTS (SELECT 1 FROM users u WHERE u.branch_id = b.id)`, params);
  await tx.query(`
    DELETE FROM activity_types t
    WHERE t.company_id = @companyId AND t.code = @code
      AND NOT EXISTS (SELECT 1 FROM activities x WHERE x.activity_type_id = t.id)`, {
    companyId: params.companyId, code: DEMO_VISIT_TYPE,
  });
}

// Returns { users, clients, visits, reports, workDays, tourPrograms, clientChanges } removed.
async function removeDemoData(tx, companyId) {
  const scope = { companyId, mark: MARK };
  const params = {
    companyId,
    users: await ids(tx, `SELECT id FROM users
      WHERE company_id = @companyId AND remarks = @mark`, scope),
    clients: await ids(tx, `SELECT id FROM accounts
      WHERE company_id = @companyId AND notes = @mark`, scope),
  };
  const workDays = await removeWorkDays(tx, params);
  const tourPrograms = await removeTourPrograms(tx, params);
  const clientChanges = await removeClientChanges(tx, params);
  const { visits, reports } = await deleteVisits(tx, params);
  await tx.query(`
    DELETE FROM account_assignments
    WHERE company_id = @companyId
      AND (account_id = ANY(@clients::int[]) OR user_id = ANY(@users::int[]))`, params);
  const areas = await deleteTerritory(tx, params);
  const clients = await tx.query("DELETE FROM accounts WHERE id = ANY(@clients::int[])", params);
  const users = await deletePeople(tx, params);
  await deleteBranchesAndType(tx, params, areas);
  return {
    users, clients: clients.rowCount, visits, reports, workDays, tourPrograms, clientChanges,
  };
}

module.exports = { removeDemoData, DEMO_VISIT_TYPE };
