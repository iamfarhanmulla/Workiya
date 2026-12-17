const db = require("../config/db");
const { ROLES } = require("../constants/roles");
const {
  companyFilter, manageableUserFilter, roleFilter, teamFilter,
} = require("../services/tenantScope");
const { toFlag } = require("./sqlValues");

const { KINDS, SELECT_PARAMS, SELECTS } = require("./adminUser.selects");

// Columns each screen may change: [column, parameter name in `values`].
const UPDATE_COLUMNS = Object.freeze({
  [KINDS.USER]: [
    ["company_id", "companyId"], ["role_id", "roleId"], ["manager_id", "managerId"],
    ["username", "username"], ["email", "email"], ["first_name", "firstName"],
    ["middle_name", "middleName"], ["last_name", "lastName"], ["display_name", "displayName"],
    ["phone_number", "phoneNumber"], ["is_active", "isActive"],
  ],
  [KINDS.EMPLOYEE]: [
    ["first_name", "firstName"], ["middle_name", "middleName"], ["last_name", "lastName"],
    ["display_name", "displayName"], ["email", "email"], ["phone_number", "phoneNumber"],
    ["company_id", "companyId"], ["manager_id", "managerId"], ["is_active", "isActive"],
    ["designation_id", "designationId"], ["branch_id", "branchId"],
  ],
  [KINDS.MANAGER]: [
    ["first_name", "firstName"], ["middle_name", "middleName"], ["last_name", "lastName"],
    ["display_name", "displayName"], ["email", "email"], ["phone_number", "phoneNumber"],
    ["company_id", "companyId"], ["manager_id", "managerId"], ["is_active", "isActive"],
    ["designation_id", "designationId"], ["branch_id", "branchId"],
  ],
});

// Left empty on edit, the current company / username stays (company_id is NULL only for a
// Super Admin; username is NOT NULL).
const KEEP_WHEN_NULL = new Set(["company_id", "username"]);

function setClause(column, name) {
  return KEEP_WHEN_NULL.has(column)
    ? `${column} = COALESCE(@${name}, ${column})`
    : `${column} = @${name}`;
}

const KIND_ROLES = Object.freeze({
  [KINDS.EMPLOYEE]: ROLES.EMPLOYEE,
  [KINDS.MANAGER]: ROLES.MANAGER,
});

// The rows of `kind` the actor may see or change. Users: the actor's company, never a
// SUPER_ADMIN. Employees / managers: that role, in the actor's company (a MANAGER: only
// themselves and their team).
function scopeFor(kind, actor, params, prefix = "") {
  if (kind === KINDS.USER) {
    return manageableUserFilter(actor, params, prefix);
  }
  const role = roleFilter(KIND_ROLES[kind], params, prefix);
  const company = companyFilter(actor, `${prefix}company_id`, params);
  return `${role} AND ${company} AND ${teamFilter(actor, "PEOPLE", `${prefix}id`, params)}`;
}

async function list(kind, actor) {
  const params = { ...SELECT_PARAMS };
  const scope = scopeFor(kind, actor, params, "u.");
  const { rows } = await db.query(`${SELECTS[kind]}
    WHERE NOT u.is_deleted AND ${scope}
    ORDER BY u.created_at DESC`, params);
  return rows;
}

async function findById(kind, actor, id) {
  const params = { ...SELECT_PARAMS, id };
  const scope = scopeFor(kind, actor, params, "u.");
  const { rows } = await db.query(`${SELECTS[kind]}
    WHERE u.id = @id AND NOT u.is_deleted AND ${scope}`, params);
  return rows[0] || null;
}

async function existsInScope(kind, actor, id) {
  const params = { id };
  const scope = scopeFor(kind, actor, params);
  const { rowCount } = await db.query(
    `SELECT id FROM users WHERE id = @id AND NOT is_deleted AND ${scope}`,
    params,
  );
  return rowCount > 0;
}

async function roleCodeOf(roleId) {
  const { rows } = await db.query("SELECT code FROM roles WHERE id = @roleId", { roleId });
  return rows[0] ? rows[0].code : null;
}

async function roleIdByCode(code) {
  const { rows } = await db.query(
    "SELECT id FROM roles WHERE code = @code AND NOT is_deleted",
    { code },
  );
  return rows[0] ? rows[0].id : null;
}

// first_name and last_name are NOT NULL: a blank one is stored as "".
const nameText = (value) => (typeof value === "string" ? value.trim() : "");

// users.username is NOT NULL (unique per company, any case): a blank one becomes the email,
// which is unique in the company too.
function usernameOf(fields) {
  const typed = typeof fields.username === "string" ? fields.username.trim() : "";
  return (typed || fields.email || "").slice(0, 100) || null;
}

// users.display_name is NOT NULL: a blank one falls back to the name, then the username,
// then the email.
function displayNameOf(fields) {
  const typed = typeof fields.displayName === "string" ? fields.displayName.trim() : "";
  const name = [fields.firstName, fields.lastName].filter(Boolean).join(" ").trim();
  return typed || name || fields.username || fields.email || null;
}

// New accounts start active (status 1). Empty optional form values are stored as NULL.
// mustChangePassword: the admin typed the password, so the user must replace it.
// Returns the new id.
async function insert(fields) {
  const params = {
    companyId: fields.companyId ?? null,
    roleId: fields.roleId ?? null,
    managerId: fields.managerId || null,
    username: usernameOf(fields),
    email: fields.email,
    passwordHash: fields.passwordHash,
    passwordSalt: fields.passwordSalt,
    passwordIterations: fields.passwordIterations,
    firstName: nameText(fields.firstName),
    middleName: fields.middleName || null,
    lastName: nameText(fields.lastName),
    displayName: displayNameOf(fields),
    phoneNumber: fields.phoneNumber || null,
    mustChangePassword: fields.mustChangePassword === true,
    designationId: fields.designationId || null,
    branchId: fields.branchId || null,
    createdBy: fields.createdBy ?? null,
  };
  const { rows } = await db.query(`
    INSERT INTO users
      (company_id, role_id, manager_id, username, email,
       password_hash, password_salt, password_iterations,
       first_name, middle_name, last_name, display_name, phone_number,
       status, is_active, must_change_password, designation_id, branch_id,
       created_by, updated_by)
    VALUES
      (@companyId, @roleId, @managerId, @username, @email,
       @passwordHash, @passwordSalt, @passwordIterations,
       @firstName, @middleName, @lastName, @displayName, @phoneNumber,
       1, true, @mustChangePassword, @designationId, @branchId, @createdBy, @createdBy)
    RETURNING id
  `, params);
  return rows[0].id;
}

// Only the columns of `kind` are written; missing values become NULL, as before, except
// isActive, which defaults to active, and company_id, which is kept.
// values.clearPlacement: the person moved company, so the old designation and HQ go.
async function update(kind, actor, id, values) {
  const params = { id, updatedBy: actor.id };
  const username = typeof values.username === "string" ? values.username.trim() : "";
  const row = {
    ...values,
    username: username || null,
    firstName: nameText(values.firstName),
    lastName: nameText(values.lastName),
    displayName: displayNameOf(values),
  };
  const sets = UPDATE_COLUMNS[kind].map(([column, name]) => {
    params[name] = name === "isActive" ? toFlag(row.isActive) : row[name] ?? null;
    return setClause(column, name);
  });
  if (values.clearPlacement && kind === KINDS.USER) {
    sets.push("designation_id = NULL", "branch_id = NULL");
  }
  const scope = scopeFor(kind, actor, params);
  const { rowCount } = await db.query(`
    UPDATE users SET ${sets.join(", ")}, updated_at = now(), updated_by = @updatedBy
    WHERE id = @id AND NOT is_deleted AND ${scope}`, params);
  return rowCount > 0;
}

async function setActive(kind, actor, id, isActive) {
  const params = { id, isActive: toFlag(isActive, false), updatedBy: actor.id };
  const scope = scopeFor(kind, actor, params);
  const { rowCount } = await db.query(`
    UPDATE users SET is_active = @isActive, updated_at = now(), updated_by = @updatedBy
    WHERE id = @id AND NOT is_deleted AND ${scope}`, params);
  return rowCount > 0;
}

async function softDelete(kind, actor, id) {
  const params = { id, updatedBy: actor.id };
  const scope = scopeFor(kind, actor, params);
  const { rowCount } = await db.query(`
    UPDATE users SET is_deleted = true, is_active = false,
      deleted_at = now(), deleted_by = @updatedBy, updated_at = now(), updated_by = @updatedBy
    WHERE id = @id AND NOT is_deleted AND ${scope}`, params);
  return rowCount > 0;
}

async function listRoles() {
  const { rows } = await db.query(`
    SELECT id AS "Id", name AS "Name", code AS "Code", description AS "Description"
    FROM roles WHERE is_active AND NOT is_deleted
    ORDER BY name`);
  return rows;
}

// Active managers for dropdowns, limited to the actor's company (a MANAGER: themselves and the
// managers in their team).
async function listManagerOptions(actor) {
  const params = {};
  const role = roleFilter(ROLES.MANAGER, params, "u.");
  const scope = `${companyFilter(actor, "u.company_id", params)}`
    + ` AND ${teamFilter(actor, "PEOPLE", "u.id", params)}`;
  const { rows } = await db.query(`
    SELECT u.id AS "Id", concat(u.first_name, ' ', u.last_name) AS "Name",
      u.company_id AS "CompanyId", c.name AS "CompanyName"
    FROM users u
    LEFT JOIN companies c ON c.id = u.company_id
    WHERE NOT u.is_deleted AND u.is_active AND ${role} AND ${scope}
    ORDER BY u.first_name`, params);
  return rows;
}

// A person as the audit log records them (never the password), deleted or not.
async function auditSnapshot(id) {
  const { rows } = await db.query(`
    SELECT u.company_id AS "companyId", r.code AS "role", u.email, u.username,
      u.first_name AS "firstName", u.last_name AS "lastName", u.display_name AS "displayName",
      u.phone_number AS "phoneNumber", u.manager_id AS "managerId",
      u.designation_id AS "designationId", u.branch_id AS "branchId",
      u.is_active AS "isActive", u.is_deleted AS "isDeleted"
    FROM users u LEFT JOIN roles r ON r.id = u.role_id
    WHERE u.id = @id`, { id });
  return rows[0] || null;
}

module.exports = {
  KINDS,
  auditSnapshot,
  list,
  findById,
  existsInScope,
  roleCodeOf,
  roleIdByCode,
  insert,
  update,
  displayNameOf,
  setActive,
  softDelete,
  listRoles,
  listManagerOptions,
};
