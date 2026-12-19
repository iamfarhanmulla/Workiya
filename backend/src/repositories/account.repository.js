const db = require("../config/db");
const {
  companyFilter, teamManagerId, teamSql, toId,
} = require("../services/tenantScope");

const ACCOUNT_COLUMNS = `
  a.id, a.company_id, a.name, a.phone_number, a.email, a.address,
  a.city, a.state, a.country, a.latitude, a.longitude, a.photo_url, a.notes,
  a.extra_fields, a.is_active, a.created_at, a.updated_at,
  a.client_type_id, a.category_id, cat.name AS category_name, cat.color AS category_color,
  a.area_id, ar.name AS area_name, ar.branch_id, br.name AS branch_name, a.list_status,
  (SELECT json_build_object('id', r.id, 'type', r.request_type)
    FROM client_change_requests r
    WHERE r.account_id = a.id AND r.status = 'PENDING' AND NOT r.is_deleted
    ORDER BY r.created_at DESC, r.id DESC LIMIT 1) AS pending_request`;

// Category, area and branch names come along with each client.
const ACCOUNT_FROM = `FROM accounts a
  LEFT JOIN client_categories cat ON cat.company_id = a.company_id AND cat.id = a.category_id
  LEFT JOIN areas ar ON ar.company_id = a.company_id AND ar.id = a.area_id
  LEFT JOIN branches br ON br.company_id = ar.company_id AND br.id = ar.branch_id`;

// filters key -> [parameter, SQL]; the value is bound when present.
const ID_FILTERS = Object.freeze([
  ["clientTypeId", "a.client_type_id = @clientTypeId"],
  ["categoryId", "a.category_id = @categoryId"],
  ["areaId", "a.area_id = @areaId"],
  ["branchId", "ar.branch_id = @branchId"],
]);
const LOCATION_FILTERS = Object.freeze({
  tagged: "a.latitude IS NOT NULL AND a.longitude IS NOT NULL",
  untagged: "(a.latitude IS NULL OR a.longitude IS NULL)",
});

// A rep sees an account while they hold an active assignment to it, and the clients they
// asked to add that are still waiting for approval.
const ASSIGNED_TO_ME = `(EXISTS (
  SELECT 1 FROM account_assignments aa
  WHERE aa.account_id = a.id AND NOT aa.is_deleted AND aa.user_id = @me)
  OR (a.list_status = 'PENDING' AND a.created_by = @me))`;

// Lists show listed clients plus the caller's own clients waiting for approval; a listStatus
// filter shows only that status (within what the caller may see).
const DEFAULT_LIST_STATUS = `(a.list_status = 'LISTED'
  OR (a.list_status = 'PENDING' AND a.created_by = @caller))`;

function listStatusClause(params, scope, filters) {
  if (filters.listStatus) {
    Object.assign(params, { listStatus: filters.listStatus });
    return "a.list_status = @listStatus";
  }
  Object.assign(params, { caller: toId(scope.user && scope.user.id) });
  return DEFAULT_LIST_STATUS;
}

// A MANAGER's clients: assigned to them or their team, or added by them or their team.
// Clients nobody in the team has stay with the Company Admin.
const TEAM_CLIENT = `(EXISTS (
  SELECT 1 FROM account_assignments aa
  WHERE aa.account_id = a.id AND NOT aa.is_deleted AND ${teamSql("aa.user_id")})
  OR ${teamSql("a.created_by")})`;

// Case-insensitive, like the SQL Server collation the API was built on.
const SEARCH_CLAUSE = "(a.name ILIKE @search OR a.city ILIKE @search"
  + " OR a.phone_number ILIKE @search OR a.email ILIKE @search)";

const TARGET = "WHERE id = @id AND company_id = @companyId AND NOT is_deleted";

// Escapes LIKE wildcards; backslash is PostgreSQL's default LIKE escape character.
function escapeLike(value) {
  return value.replace(/[\\%_]/g, "\\$&");
}

// WHERE predicate for the rows a scope may see; adds its values to params.
// scope = { user, companyId?, assignedUserId? }.
function scopeClause(params, scope) {
  const clauses = ["NOT a.is_deleted", companyFilter(scope.user, "a.company_id", params)];
  if (scope.companyId) {
    Object.assign(params, { filterCompanyId: scope.companyId });
    clauses.push("a.company_id = @filterCompanyId");
  }
  if (scope.assignedUserId) {
    Object.assign(params, { me: scope.assignedUserId });
    clauses.push(ASSIGNED_TO_ME);
  }
  const managerId = teamManagerId(scope.user, "CLIENTS");
  if (managerId !== null) {
    Object.assign(params, { teamManagerId: managerId, teamCompanyId: toId(scope.user.companyId) });
    clauses.push(TEAM_CLIENT);
  }
  return clauses.join(" AND ");
}

function listClause(params, scope, filters) {
  const clauses = [scopeClause(params, scope), listStatusClause(params, scope, filters)];
  if (filters.search) {
    Object.assign(params, { search: `%${escapeLike(filters.search)}%` });
    clauses.push(SEARCH_CLAUSE);
  }
  if (typeof filters.isActive === "boolean") {
    Object.assign(params, { isActive: filters.isActive });
    clauses.push("a.is_active = @isActive");
  }
  ID_FILTERS.forEach(([key, sql]) => {
    if (filters[key]) {
      Object.assign(params, { [key]: filters[key] });
      clauses.push(sql);
    }
  });
  if (LOCATION_FILTERS[filters.location]) {
    clauses.push(LOCATION_FILTERS[filters.location]);
  }
  return clauses.join(" AND ");
}

async function list(scope, filters) {
  const params = {
    offset: (filters.page - 1) * filters.pageSize,
    pageSize: filters.pageSize,
  };
  const where = listClause(params, scope, filters);
  const [count, page] = await Promise.all([
    db.query(`SELECT COUNT(*) AS total ${ACCOUNT_FROM} WHERE ${where}`, params),
    db.query(
      `SELECT ${ACCOUNT_COLUMNS}
       ${ACCOUNT_FROM}
       WHERE ${where}
       ORDER BY a.name, a.id
       LIMIT @pageSize OFFSET @offset`,
      params,
    ),
  ]);
  return { total: count.rows[0].total, rows: page.rows };
}

// tx: the caller's transaction (withTransaction), or the pool when omitted.
async function findById(id, scope, tx = db) {
  const params = { id };
  const where = scopeClause(params, scope);
  const { rows } = await tx.query(
    `SELECT ${ACCOUNT_COLUMNS}
     ${ACCOUNT_FROM}
     WHERE a.id = @id AND ${where}`,
    params,
  );
  return rows[0] || null;
}

// Values of the profile columns shared by insert and update. extra_fields is jsonb: the
// object is sent as JSON, and an empty set of values is stored as NULL.
function fieldParams(fields) {
  const extra = fields.extraFields;
  return {
    name: fields.name,
    phoneNumber: fields.phoneNumber,
    email: fields.email,
    address: fields.address,
    city: fields.city,
    state: fields.state,
    country: fields.country,
    latitude: fields.latitude,
    longitude: fields.longitude,
    photoUrl: fields.photoUrl,
    notes: fields.notes,
    extraFields: extra && Object.keys(extra).length > 0 ? extra : null,
    clientTypeId: fields.clientTypeId ?? null,
    categoryId: fields.categoryId ?? null,
    areaId: fields.areaId ?? null,
  };
}

async function insert(companyId, fields, userId) {
  const { rows } = await db.query(
    `INSERT INTO accounts
       (company_id, name, phone_number, email, address, city, state, country,
        latitude, longitude, photo_url, notes, extra_fields, client_type_id, category_id,
        area_id, created_by, updated_by)
     VALUES
       (@companyId, @name, @phoneNumber, @email, @address, @city, @state, @country,
        @latitude, @longitude, @photoUrl, @notes, @extraFields, @clientTypeId, @categoryId,
        @areaId, @userId, @userId)
     RETURNING id`,
    { ...fieldParams(fields), companyId, userId },
  );
  return rows[0].id;
}

async function update(id, companyId, fields, userId) {
  const { rowCount } = await db.query(
    `UPDATE accounts SET
       name = @name, phone_number = @phoneNumber, email = @email, address = @address,
       city = @city, state = @state, country = @country,
       latitude = @latitude, longitude = @longitude, photo_url = @photoUrl,
       notes = @notes, extra_fields = @extraFields, client_type_id = @clientTypeId,
       category_id = @categoryId, area_id = @areaId,
       updated_at = now(), updated_by = @userId
     ${TARGET}`,
    {
      ...fieldParams(fields), id, companyId, userId,
    },
  );
  return rowCount;
}

async function setStatus(id, companyId, isActive, userId) {
  const { rowCount } = await db.query(
    `UPDATE accounts SET is_active = @isActive, updated_at = now(), updated_by = @userId
     ${TARGET}`,
    {
      id, companyId, isActive, userId,
    },
  );
  return rowCount;
}

async function softDelete(id, companyId, userId, tx = db) {
  const { rowCount } = await tx.query(
    `UPDATE accounts SET
       is_deleted = true, is_active = false, updated_at = now(), updated_by = @userId
     ${TARGET}`,
    { id, companyId, userId },
  );
  return rowCount;
}

// Runs work(tx) in one transaction: commit on success, roll back on error (config/db).
function withTransaction(work) {
  return db.withTransaction(work);
}

// How many clients of each type the scope sees (null: clients without a type).
async function typeCounts(scope, filters = {}) {
  const params = {};
  const where = `${scopeClause(params, scope)} AND ${listStatusClause(params, scope, filters)}`;
  const { rows } = await db.query(
    `SELECT a.client_type_id, count(*)::int AS total FROM accounts a WHERE ${where}
     GROUP BY a.client_type_id`,
    params,
  );
  return rows;
}

module.exports = {
  list, findById, insert, update, setStatus, softDelete, withTransaction, typeCounts,
};
