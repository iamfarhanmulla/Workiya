const { MARK } = require("./load");
const { reserveIds, classification } = require("./insertWork");
const { localAt } = require("./insertTourExtras");

// Writes the demo client change requests (scripts/demo/clientChanges.js) inside the caller's
// transaction: the waiting new clients (accounts with list_status PENDING, tagged DEMO_DATA
// like every demo client), the visits of the ones added during a visit (activities, source
// FIELD, done), then every request.

const PENDING_CLIENTS_SQL = `
  INSERT INTO accounts (id, company_id, name, phone_number, city, state, country, notes,
    client_type_id, category_id, area_id, list_status, created_at, created_by, updated_by)
  SELECT r.id, @companyId, r.name, r.phone, r.city, r.state, 'India', @mark, r.client_type_id,
    r.category_id, r.area_id, 'PENDING', ${localAt("r.at_day", "r.at_min")}, r.user_id, r.user_id
  FROM jsonb_to_recordset(@rows::jsonb) AS r (id int, name text, phone text, city text,
    state text, client_type_id int, category_id int, area_id int, at_day date, at_min int,
    user_id int)`;

const VISITS_SQL = `
  INSERT INTO activities (company_id, activity_type_id, account_id, assigned_to, assigned_by,
    title, status, priority, due_at, completed_at, source, created_at, created_by, updated_by)
  SELECT @companyId, @typeId, r.account_id, r.user_id, r.user_id, left('Visit: ' || r.name, 300),
    'Completed', 'Medium', ${localAt("r.at_day", "r.at_min")}, ${localAt("r.at_day", "r.at_min")},
    'FIELD', ${localAt("r.at_day", "r.at_min")}, r.user_id, r.user_id
  FROM jsonb_to_recordset(@rows::jsonb) AS r (account_id int, user_id int, name text,
    at_day date, at_min int)`;

const REQUESTS_SQL = `
  INSERT INTO client_change_requests (company_id, request_type, account_id, requested_by,
    source, status, changes, reason, removal_reason, duplicate_of_account_id, duplicate_hint,
    decided_by, decided_at, decision_note, applied_fields, created_at, created_by, updated_by)
  SELECT @companyId, r.type, r.account_id, r.user_id, r.source, r.status, r.changes, r.reason,
    r.removal_reason, r.duplicate_of, r.hint, r.decider, ${localAt("r.dec_day", "r.dec_min")},
    r.note, r.applied, ${localAt("r.sent_day", "r.sent_min")}, r.user_id, r.user_id
  FROM jsonb_to_recordset(@rows::jsonb) AS r (type text, account_id int, user_id int,
    source text, status text, changes jsonb, reason text, removal_reason text,
    duplicate_of int, hint jsonb, decider int, dec_day date, dec_min int, note text,
    applied jsonb, sent_day date, sent_min int)`;

async function insertRows(tx, sql, params, rows) {
  if (rows.length === 0) return;
  await tx.query(sql, { ...params, rows: JSON.stringify(rows) });
}

// The waiting new clients, in request order: their reserved ids by request index.
async function insertPendingClients(tx, ctx, plan, place) {
  const news = plan.clientChanges.requests.map((r, i) => ({ r, i })).filter(({ r }) => r.newClient);
  const ids = await reserveIds(tx, "accounts", news.length);
  const rows = news.map(({ r }, n) => {
    const source = plan.clients[r.newClient.sourceKey];
    return {
      id: ids[n],
      name: r.newClient.name,
      phone: r.newClient.phone,
      city: source.city,
      state: source.state,
      area_id: place.areaOf(source),
      at_day: r.sent.date,
      at_min: r.sent.minutes,
      user_id: ctx.userIds.get(r.repKey),
      ...classification(ctx.lookups, source),
    };
  });
  await insertRows(tx, PENDING_CLIENTS_SQL, {
    companyId: ctx.company.id, timeZone: ctx.company.time_zone, mark: MARK,
  }, rows);
  return new Map(news.map(({ i }, n) => [i, ids[n]]));
}

function visitRows(ctx, plan, accountOf) {
  return plan.clientChanges.requests.flatMap((r, i) => (r.visits || []).map((v) => ({
    account_id: accountOf.get(i),
    user_id: ctx.userIds.get(r.repKey),
    name: r.newClient.name,
    at_day: v.date,
    at_min: v.minutes,
  })));
}

function requestRow(ctx, plan, r, accountId) {
  const dup = r.duplicateOfKey !== null && r.duplicateOfKey !== undefined
    ? { id: ctx.clientIds[r.duplicateOfKey], name: plan.clients[r.duplicateOfKey].name } : null;
  return {
    type: r.type,
    account_id: accountId,
    user_id: ctx.userIds.get(r.repKey),
    source: r.source || "CLIENTS",
    status: r.status,
    changes: r.changes || (r.newClient ? { name: r.newClient.name, phoneNumber: r.newClient.phone }
      : {}),
    reason: r.reason ?? null,
    removal_reason: r.removalReason ?? null,
    duplicate_of: null,
    hint: dup ? [{ ...dup, reason: "SAME_PHONE" }] : null,
    decider: r.deciderKey ? ctx.userIds.get(r.deciderKey) ?? null : null,
    dec_day: r.decided ? r.decided.date : null,
    dec_min: r.decided ? r.decided.minutes : null,
    note: r.decisionNote ?? null,
    applied: r.appliedFields ?? null,
    sent_day: r.sent.date,
    sent_min: r.sent.minutes,
  };
}

// ctx: { company, lookups, userIds, typeId, clientIds }; place: insertTerritory's.
// Returns { requests, pendingClients, visits }.
async function insertClientChanges(tx, ctx, plan, place) {
  const changes = plan.clientChanges;
  if (!changes || changes.requests.length === 0) {
    return { requests: 0, pendingClients: 0, visits: 0 };
  }
  const accountOf = await insertPendingClients(tx, ctx, plan, place);
  const visits = visitRows(ctx, plan, accountOf);
  const params = { companyId: ctx.company.id, timeZone: ctx.company.time_zone };
  await insertRows(tx, VISITS_SQL, { ...params, typeId: ctx.typeId }, visits);
  const rows = changes.requests.map((r, i) => requestRow(
    ctx,
    plan,
    r,
    accountOf.get(i) ?? ctx.clientIds[r.clientKey],
  ));
  await insertRows(tx, REQUESTS_SQL, params, rows);
  return { requests: rows.length, pendingClients: accountOf.size, visits: visits.length };
}

module.exports = { insertClientChanges, requestRow };
