const db = require("../config/db");
const { ROLES } = require("../constants/roles");
const {
  companyFilter, manageableUserFilter, roleFilter, teamFilter,
} = require("../services/tenantScope");
const { toFlag } = require("./sqlValues");

// The legacy admin screens (users, employees, managers) read PascalCase keys, so every column
// is aliased back to the name the frontend used before the move to PostgreSQL.
const KINDS = Object.freeze({ USER: "user", EMPLOYEE: "employee", MANAGER: "manager" });

// Bound to every list / detail query; only the employee query references it.
const SELECT_PARAMS = Object.freeze({ completedStatus: "Completed" });

const PERSON_COLUMNS = `
  u.first_name AS "FirstName", u.middle_name AS "MiddleName", u.last_name AS "LastName",
  u.display_name AS "DisplayName", u.email AS "Email", u.phone_number AS "PhoneNumber",
  u.profile_photo_url AS "ProfilePhotoUrl"`;
const COMPANY_COLUMNS = 'u.company_id AS "CompanyId", c.name AS "CompanyName"';
const ROLE_COLUMNS = 'u.role_id AS "RoleId", r.name AS "RoleName"';
const MANAGER_COLUMNS = `u.manager_id AS "ManagerId",
  concat(m.first_name, ' ', m.last_name) AS "ManagerName"`;
const STATE_COLUMNS = `u.status AS "Status", u.is_active AS "IsActive",
  u.created_at AS "CreatedAtUtc", u.updated_at AS "UpdatedAtUtc"`;

const BASE_FROM = `
  FROM users u
  LEFT JOIN companies c ON c.id = u.company_id
  LEFT JOIN roles r ON r.id = u.role_id`;
const MANAGER_JOIN = "LEFT JOIN users m ON m.id = u.manager_id";

// Place in the organisation: designation (title and level), branch / HQ and covered areas.
const ORG_COLUMNS = `u.designation_id AS "DesignationId", dsg.name AS "DesignationName",
  dsg.level AS "DesignationLevel", u.branch_id AS "BranchId", br.name AS "BranchName",
  COALESCE((SELECT json_agg(json_build_object('id', ar.id, 'name', ar.name)
              ORDER BY ar.name)
            FROM area_assignments aa
            JOIN areas ar ON ar.company_id = aa.company_id AND ar.id = aa.area_id
              AND NOT ar.is_deleted
            WHERE aa.user_id = u.id AND NOT aa.is_deleted), '[]'::json) AS "Areas"`;
const ORG_JOIN = `LEFT JOIN designations dsg ON dsg.company_id = u.company_id
    AND dsg.id = u.designation_id
  LEFT JOIN branches br ON br.company_id = u.company_id AND br.id = u.branch_id`;

// Invite state: null once accepted (or never invited), "NotSent" before any link was emailed
// (an import or "send later"), "Invited" while the newest link works, "Expired" after it
// lapses. MustChangePassword: still on a temporary password an admin gave out.
const INVITE_COLUMNS = `u.invited_at AS "InvitedAt", inv.expires_at AS "InviteExpiresAt",
  CASE
    WHEN u.invited_at IS NULL OR u.invite_accepted_at IS NOT NULL THEN NULL
    WHEN inv.links = 0 THEN 'NotSent'
    WHEN inv.expires_at > now() THEN 'Invited'
    ELSE 'Expired'
  END AS "InviteStatus",
  u.must_change_password AS "MustChangePassword"`;
const INVITE_JOIN = `LEFT JOIN LATERAL (
    SELECT count(*) AS links,
      max(p.expires_at) FILTER (WHERE p.used_at IS NULL AND NOT p.is_deleted) AS expires_at
    FROM password_reset_codes p
    WHERE p.user_id = u.id AND p.purpose = 'INVITE'
  ) inv ON true`;

// Task counts come from activities (the old Tasks rows were copied there).
const SELECTS = Object.freeze({
  [KINDS.USER]: `SELECT u.id AS "Id", ${COMPANY_COLUMNS}, ${ROLE_COLUMNS}, ${MANAGER_COLUMNS},
    u.username AS "Username", u.email AS "Email", u.first_name AS "FirstName",
    u.middle_name AS "MiddleName", u.last_name AS "LastName",
    u.display_name AS "DisplayName", u.phone_number AS "PhoneNumber",
    u.profile_photo_url AS "ProfilePhotoUrl", u.status AS "Status", u.is_active AS "IsActive",
    u.is_deleted AS "IsDeleted", u.created_at AS "CreatedAtUtc", u.updated_at AS "UpdatedAtUtc",
    r.code AS "RoleCode", u.last_login_at AS "LastLoginAt",
    ${INVITE_COLUMNS}
    ${BASE_FROM} ${MANAGER_JOIN} ${INVITE_JOIN}`,
  [KINDS.EMPLOYEE]: `SELECT u.id AS "Id", ${PERSON_COLUMNS}, ${COMPANY_COLUMNS},
    ${ROLE_COLUMNS}, ${MANAGER_COLUMNS}, ${STATE_COLUMNS}, ${ORG_COLUMNS},
    (SELECT count(*) FROM activities a
      WHERE a.assigned_to = u.id AND NOT a.is_deleted) AS "TaskCount",
    (SELECT count(*) FROM activities a
      WHERE a.assigned_to = u.id AND a.status = @completedStatus AND NOT a.is_deleted)
      AS "TaskDone",
    ${INVITE_COLUMNS}
    ${BASE_FROM} ${MANAGER_JOIN} ${ORG_JOIN} ${INVITE_JOIN}`,
  [KINDS.MANAGER]: `SELECT u.id AS "Id", ${PERSON_COLUMNS}, ${COMPANY_COLUMNS},
    ${ROLE_COLUMNS}, ${MANAGER_COLUMNS}, ${STATE_COLUMNS}, ${ORG_COLUMNS},
    (SELECT count(*) FROM users e
      WHERE e.manager_id = u.id AND NOT e.is_deleted) AS "EmployeeCount",
    (SELECT count(*) FROM activities a
      WHERE a.assigned_by = u.id AND NOT a.is_deleted) AS "TaskCount",
    ${INVITE_COLUMNS}
    ${BASE_FROM} ${MANAGER_JOIN} ${ORG_JOIN} ${INVITE_JOIN}`,
});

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

// users.company_id and username are NOT NULL: left empty on edit, the current one stays.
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

// Any user row, deleted or not, in any company (citext: case-insensitive).
async function emailInUse(email) {
  const { rowCount } = await db.query(
    "SELECT 1 FROM users WHERE email = @email LIMIT 1",
    { email },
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

// users.username is NOT NULL (unique per company): a blank one becomes the email, which is
// unique too.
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
  emailInUse,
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
