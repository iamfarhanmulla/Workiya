// Deletes the demo client change requests inside the caller's transaction, before the visits,
// clients and people go: requests made by a demo person or about a demo client (the waiting
// new clients are demo clients too, tagged DEMO_DATA). A demo person who decided a real
// request is cleared from it, never deleted. params: { companyId, users: [ids], clients: [ids] }.

// Returns the number of requests deleted.
async function removeClientChanges(tx, params) {
  const removed = await tx.query(`
    DELETE FROM client_change_requests
    WHERE company_id = @companyId
      AND (requested_by = ANY(@users::int[]) OR account_id = ANY(@clients::int[])
        OR duplicate_of_account_id = ANY(@clients::int[]))`, params);
  await tx.query(`
    UPDATE client_change_requests SET decided_by = NULL, updated_at = now()
    WHERE company_id = @companyId AND decided_by = ANY(@users::int[])`, params);
  return removed.rowCount;
}

module.exports = { removeClientChanges };
