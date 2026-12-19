const db = require("../config/db");
const { CLIENT_FIELDS } = require("../constants/clientChanges");

// The client (accounts) side of client changes: a waiting client, applying approved fields,
// list status, assignments, merging a duplicate and what removing a client does to planned
// visits. Every write takes the caller's transaction (tx).

const TARGET = "WHERE company_id = @companyId AND id = @accountId AND NOT is_deleted";

function jsonOrNull(value) {
  return value && typeof value === "object" && Object.keys(value).length > 0
    ? JSON.stringify(value) : null;
}

// fields: camelCase client fields (constants CLIENT_FIELDS) -> id of a PENDING client.
async function insertPending(tx, companyId, fields, userId) {
  const { rows } = await tx.query(`
    INSERT INTO accounts (company_id, name, phone_number, email, address, city, state, country,
      notes, extra_fields, client_type_id, category_id, area_id, list_status, created_by,
      updated_by)
    VALUES (@companyId, @name, @phoneNumber, @email, @address, @city, @state, @country, @notes,
      @extraFields::jsonb, @clientTypeId, @categoryId, @areaId, 'PENDING', @userId, @userId)
    RETURNING id`, {
    companyId,
    name: fields.name,
    phoneNumber: fields.phoneNumber ?? null,
    email: fields.email ?? null,
    address: fields.address ?? null,
    city: fields.city ?? null,
    state: fields.state ?? null,
    country: fields.country ?? null,
    notes: fields.notes ?? null,
    extraFields: jsonOrNull(fields.extraFields),
    clientTypeId: fields.clientTypeId ?? null,
    categoryId: fields.categoryId ?? null,
    areaId: fields.areaId ?? null,
    userId,
  });
  return rows[0].id;
}

// Sets only the given fields (keys of CLIENT_FIELDS). Returns the rows changed.
async function applyFields(tx, { companyId, accountId, userId }, fields) {
  const keys = Object.keys(fields).filter((key) => CLIENT_FIELDS[key]);
  if (keys.length === 0) return 0;
  const params = { companyId, accountId, userId };
  const sets = keys.map((key) => {
    params[key] = key === "extraFields" ? jsonOrNull(fields[key]) : fields[key] ?? null;
    return key === "extraFields" ? "extra_fields = @extraFields::jsonb"
      : `${CLIENT_FIELDS[key]} = @${key}`;
  });
  const { rowCount } = await tx.query(`
    UPDATE accounts SET ${sets.join(", ")}, updated_at = now(), updated_by = @userId
    ${TARGET}`, params);
  return rowCount;
}

async function setListStatus(tx, { companyId, accountId, userId }, listStatus, isActive) {
  await tx.query(`
    UPDATE accounts SET list_status = @listStatus, is_active = @isActive, updated_at = now(),
      updated_by = @userId
    ${TARGET}`, {
    companyId, accountId, userId, listStatus, isActive,
  });
}

async function softDelete(tx, { companyId, accountId, userId }) {
  await tx.query(`
    UPDATE accounts SET is_deleted = true, is_active = false, updated_at = now(),
      updated_by = @userId
    ${TARGET}`, { companyId, accountId, userId });
  await tx.query(`
    UPDATE account_assignments SET is_deleted = true, updated_at = now(), updated_by = @userId
    WHERE company_id = @companyId AND account_id = @accountId AND NOT is_deleted`, {
    companyId, accountId, userId,
  });
}

// A manual assignment of the client to a person (kept when they already have one).
async function addAssignment(tx, { companyId, accountId, userId }, assigneeId) {
  await tx.query(`
    INSERT INTO account_assignments (company_id, account_id, user_id, source, created_by,
      updated_by)
    VALUES (@companyId, @accountId, @assigneeId, 'MANUAL', @userId, @userId)
    ON CONFLICT (account_id, user_id) WHERE NOT is_deleted DO NOTHING`, {
    companyId, accountId, assigneeId, userId,
  });
}

// Moves what points at a duplicate client to the client it duplicates: visits (their
// reports follow through the visit), assignments and plan days. Rows the target already has
// (same person / same day) are dropped instead.
async function mergeInto(tx, { companyId, accountId, userId }, targetId) {
  const params = {
    companyId, accountId, targetId, userId,
  };
  const moved = await tx.query(`
    UPDATE activities SET account_id = @targetId, updated_at = now(), updated_by = @userId
    WHERE company_id = @companyId AND account_id = @accountId AND NOT is_deleted`, params);
  await tx.query(`
    UPDATE account_assignments x SET
      account_id = CASE WHEN t.id IS NULL THEN @targetId ELSE x.account_id END,
      is_deleted = t.id IS NOT NULL, updated_at = now(), updated_by = @userId
    FROM account_assignments x2
    LEFT JOIN account_assignments t ON t.account_id = @targetId AND t.user_id = x2.user_id
      AND NOT t.is_deleted
    WHERE x2.id = x.id AND x.company_id = @companyId AND x.account_id = @accountId
      AND NOT x.is_deleted`, params);
  await tx.query(`
    UPDATE tour_program_day_clients x SET
      account_id = CASE WHEN t.id IS NULL THEN @targetId ELSE x.account_id END,
      is_deleted = t.id IS NOT NULL, updated_at = now(), updated_by = @userId
    FROM tour_program_day_clients x2
    LEFT JOIN tour_program_day_clients t ON t.account_id = @targetId
      AND t.tour_program_day_id = x2.tour_program_day_id AND NOT t.is_deleted
    WHERE x2.id = x.id AND x.company_id = @companyId AND x.account_id = @accountId
      AND NOT x.is_deleted`, params);
  return moved.rowCount;
}

// Removing a client: switched off (never deleted), its future visits not done cancelled and
// it leaves future plan days. Past data stays. -> { cancelled, planDays }.
async function retire(tx, { companyId, accountId, userId }) {
  const params = { companyId, accountId, userId };
  await tx.query(`
    UPDATE accounts SET is_active = false, updated_at = now(), updated_by = @userId
    ${TARGET}`, params);
  const cancelled = await tx.query(`
    UPDATE activities SET status = 'Cancelled', updated_at = now(), updated_by = @userId
    WHERE company_id = @companyId AND account_id = @accountId AND NOT is_deleted
      AND status IN ('Pending', 'InProgress') AND due_at >= now()`, params);
  const planDays = await tx.query(`
    UPDATE tour_program_day_clients x SET is_deleted = true, updated_at = now(),
      updated_by = @userId
    FROM tour_program_days d, companies c
    WHERE d.id = x.tour_program_day_id AND c.id = x.company_id
      AND x.company_id = @companyId AND x.account_id = @accountId AND NOT x.is_deleted
      AND d.work_date >= (now() AT TIME ZONE c.time_zone)::date`, params);
  return { cancelled: cancelled.rowCount, planDays: planDays.rowCount };
}

// A client of the company (any list status) with its classification names, or null.
async function findAccount(companyId, accountId, q = db) {
  const { rows } = await q.query(`
    SELECT a.id, a.company_id, a.name, a.phone_number, a.email, a.address, a.city, a.state,
      a.country, a.notes, a.extra_fields, a.client_type_id, a.category_id, a.area_id,
      a.list_status, a.is_active, a.created_by, a.created_at, a.latitude, a.longitude,
      ct.singular AS client_type_name,
      cat.name AS category_name, cat.visits_per_month AS category_visits,
      ar.name AS area_name
    FROM accounts a
    LEFT JOIN client_types ct ON ct.id = a.client_type_id
    LEFT JOIN client_categories cat ON cat.id = a.category_id
    LEFT JOIN areas ar ON ar.id = a.area_id
    WHERE a.company_id = @companyId AND a.id = @accountId AND NOT a.is_deleted`, {
    companyId, accountId,
  });
  return rows[0] || null;
}

module.exports = {
  insertPending,
  applyFields,
  setListStatus,
  softDelete,
  addAssignment,
  mergeInto,
  retire,
  findAccount,
};
