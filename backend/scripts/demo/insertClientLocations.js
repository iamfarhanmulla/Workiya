// Writes the demo client location requests (scripts/demo/clientLocations.js) inside the
// caller's transaction. Each request points at the rep's latest visit with a report at that
// client and is sent 10 minutes after its check-in (decided some hours later, never after
// now). The untagged clients are written without a location by insertWork.insertClients.
// They are removed with the other client change requests (removeClientChanges.js).

const REQUESTS_SQL = `
  INSERT INTO client_change_requests (company_id, request_type, account_id, requested_by,
    source, status, changes, reason, activity_id, decided_by, decided_at, decision_note,
    applied_fields, created_at, created_by, updated_by)
  SELECT @companyId, 'LOCATION', r.account_id, r.user_id, 'VISIT', r.status, r.changes,
    r.reason, v.id, r.decider,
    CASE WHEN r.status <> 'PENDING' THEN LEAST(now(),
      v.at + interval '10 minutes' + r.decide_hours * interval '1 hour') END,
    r.note,
    CASE WHEN r.status = 'APPROVED' THEN '["latitude", "longitude"]'::jsonb END,
    LEAST(now(), v.at + interval '10 minutes'), r.user_id, r.user_id
  FROM jsonb_to_recordset(@rows::jsonb) AS r (account_id int, user_id int, status text,
    changes jsonb, reason text, decider int, note text, decide_hours int)
  CROSS JOIN LATERAL (
    SELECT a.id, COALESCE(s.check_in_at, s.submitted_at) AS at
    FROM activities a
    JOIN submissions s ON s.activity_id = a.id AND s.company_id = a.company_id
      AND NOT s.is_deleted
    WHERE a.company_id = @companyId AND a.account_id = r.account_id
      AND a.assigned_to = r.user_id AND NOT a.is_deleted
    ORDER BY COALESCE(s.check_in_at, s.submitted_at) DESC, a.id DESC
    LIMIT 1) v`;

// The stored changes: the nearest client by its id instead of its plan key.
function changesOf(ctx, changes) {
  const { nearestClientKey, nearestClient, ...rest } = changes;
  return {
    ...rest,
    nearestClient: nearestClient && nearestClientKey !== null
      ? { id: ctx.clientIds[nearestClientKey], ...nearestClient } : null,
  };
}

function requestRow(ctx, r) {
  return {
    account_id: ctx.clientIds[r.clientKey],
    user_id: ctx.userIds.get(r.repKey),
    status: r.status,
    changes: changesOf(ctx, r.changes),
    reason: r.reason,
    decider: r.deciderKey ? ctx.userIds.get(r.deciderKey) ?? null : null,
    note: r.decisionNote,
    decide_hours: r.decideHours,
  };
}

// ctx: { company, userIds, clientIds }. Returns { requests, untagged }.
async function insertClientLocations(tx, ctx, plan) {
  const locations = plan.clientLocations;
  if (!locations || locations.requests.length === 0) {
    return { requests: 0, untagged: locations ? locations.untaggedKeys.length : 0 };
  }
  const rows = locations.requests.map((r) => requestRow(ctx, r));
  const { rowCount } = await tx.query(REQUESTS_SQL, {
    companyId: ctx.company.id, rows: JSON.stringify(rows),
  });
  return { requests: rowCount, untagged: locations.untaggedKeys.length };
}

module.exports = { insertClientLocations, requestRow, changesOf };
