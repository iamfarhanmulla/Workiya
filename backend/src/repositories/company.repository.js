const db = require("../config/db");
const { ROLES } = require("../constants/roles");
const { companyFilter } = require("../services/tenantScope");
const { toFlag } = require("./sqlValues");

// The legacy Companies screen reads PascalCase keys, so columns are aliased back to them.
const COMPANY_COLUMNS = `
  c.id AS "Id", c.name AS "Name", c.key AS "Key", c.logo_url AS "LogoUrl",
  c.contact_email AS "ContactEmail", c.contact_phone AS "ContactPhone",
  c.address AS "Address", c.city AS "City", c.country AS "Country", c.plan AS "Plan",
  c.status AS "Status", c.is_active AS "IsActive", c.created_at AS "CreatedAtUtc"`;

const COUNT_COLUMNS = `
  (SELECT count(*) FROM users u
    WHERE u.company_id = c.id AND NOT u.is_deleted) AS "TotalUsers",
  (SELECT count(*) FROM users u
    WHERE u.company_id = c.id AND NOT u.is_deleted
      AND u.role_id IN (SELECT id FROM roles WHERE code = @employeeCode)) AS "EmployeeCount",
  (SELECT count(*) FROM users u
    WHERE u.company_id = c.id AND NOT u.is_deleted
      AND u.role_id IN (SELECT id FROM roles WHERE code = @managerCode)) AS "ManagerCount"`;

const COUNT_PARAMS = Object.freeze({ employeeCode: ROLES.EMPLOYEE, managerCode: ROLES.MANAGER });

const NOT_SUPER_ADMIN = "u.role_id NOT IN (SELECT id FROM roles WHERE code = @superAdminCode)";

// For the Super Admin's lists: the plan's limit, active people (the Super Admin not counted),
// the latest sign-in, and the state of the Company Admin: ACTIVE (one can sign in), PENDING
// (only an invite that still works), EXPIRED (only invites that lapsed or were never sent)
// or NONE. AdminUserId: the oldest admin still to accept, for Resend invite.
const HEALTH_COLUMNS = `
  c.industry AS "Industry", p.name AS "PlanName", p.user_limit AS "UserLimit",
  (SELECT count(*)::int FROM users u WHERE u.company_id = c.id AND NOT u.is_deleted
    AND u.is_active AND ${NOT_SUPER_ADMIN}) AS "SeatCount",
  (SELECT max(u.last_login_at) FROM users u WHERE u.company_id = c.id AND NOT u.is_deleted
    AND ${NOT_SUPER_ADMIN}) AS "LastSignInAt",
  COALESCE(adm.state, 'NONE') AS "AdminState", adm.pending_id AS "AdminUserId"`;

const HEALTH_JOINS = `
  LEFT JOIN plans p ON p.code = c.plan
  LEFT JOIN LATERAL (
    SELECT CASE
        WHEN bool_or(a.invited_at IS NULL OR a.invite_accepted_at IS NOT NULL) THEN 'ACTIVE'
        WHEN bool_or(inv.works) THEN 'PENDING'
        WHEN count(*) > 0 THEN 'EXPIRED'
      END AS state,
      min(a.id) FILTER (WHERE a.invited_at IS NOT NULL AND a.invite_accepted_at IS NULL)
        AS pending_id
    FROM users a
    LEFT JOIN LATERAL (
      SELECT bool_or(r.expires_at > now() AND r.used_at IS NULL AND NOT r.is_deleted) AS works
      FROM password_reset_codes r WHERE r.user_id = a.id AND r.purpose = 'INVITE'
    ) inv ON true
    WHERE a.company_id = c.id AND NOT a.is_deleted AND a.is_active
      AND a.role_id IN (SELECT id FROM roles WHERE code = @adminCode)
  ) adm ON true`;

const LIST_PARAMS = Object.freeze({
  ...COUNT_PARAMS, superAdminCode: ROLES.SUPER_ADMIN, adminCode: ROLES.ADMIN,
});

async function listRows(where, params) {
  const { rows } = await db.query(`
    SELECT ${COMPANY_COLUMNS}, c.updated_at AS "UpdatedAtUtc", ${COUNT_COLUMNS},
      ${HEALTH_COLUMNS}
    FROM companies c
    ${HEALTH_JOINS}
    WHERE NOT c.is_deleted${where}
    ORDER BY c.created_at DESC`, { ...LIST_PARAMS, ...params });
  return rows;
}

const list = () => listRows("", {});

// One company with the same columns as list(), for its page.
async function findWithHealth(id) {
  return (await listRows(" AND c.id = @id", { id }))[0] || null;
}

// The company's plan limit and active people (the Super Admin not counted), for the limit.
async function seatUsage(companyId, tx = db) {
  const { rows } = await tx.query(
    `
    SELECT c.name AS "companyName", p.name AS "planName", p.user_limit AS "userLimit",
      (SELECT count(*)::int FROM users u WHERE u.company_id = c.id AND NOT u.is_deleted
        AND u.is_active AND ${NOT_SUPER_ADMIN}) AS "seats"
    FROM companies c LEFT JOIN plans p ON p.code = c.plan
    WHERE c.id = @companyId AND NOT c.is_deleted`,
    { companyId, superAdminCode: ROLES.SUPER_ADMIN },
  );
  return rows[0] || null;
}

// What the company page shows: clients, completed visits this month, people per role.
async function pageCounts(id) {
  const { rows } = await db.query(
    `
    SELECT
      (SELECT count(*)::int FROM accounts a WHERE a.company_id = @id AND NOT a.is_deleted)
        AS "clients",
      (SELECT count(*)::int FROM activities a WHERE a.company_id = @id AND NOT a.is_deleted
        AND a.status = 'Completed' AND a.completed_at >= date_trunc('month', now()))
        AS "visitsThisMonth",
      (SELECT count(*)::int FROM activities a WHERE a.company_id = @id AND NOT a.is_deleted
        AND a.status = 'Completed') AS "visitsDone",
      (SELECT count(*)::int FROM users u JOIN roles r ON r.id = u.role_id
        WHERE u.company_id = @id AND NOT u.is_deleted AND r.code = @adminCode) AS "admins",
      (SELECT count(*)::int FROM users u JOIN roles r ON r.id = u.role_id
        WHERE u.company_id = @id AND NOT u.is_deleted AND r.code = @managerCode) AS "managers",
      (SELECT count(*)::int FROM users u JOIN roles r ON r.id = u.role_id
        WHERE u.company_id = @id AND NOT u.is_deleted AND r.code = @employeeCode) AS "employees"`,
    {
      id, adminCode: ROLES.ADMIN, managerCode: ROLES.MANAGER, employeeCode: ROLES.EMPLOYEE,
    },
  );
  return rows[0];
}

async function findById(id) {
  const { rows } = await db.query(`
    SELECT ${COMPANY_COLUMNS}, ${COUNT_COLUMNS}
    FROM companies c
    WHERE c.id = @id AND NOT c.is_deleted`, { ...COUNT_PARAMS, id });
  return rows[0] || null;
}

// Active companies for dropdowns; anyone but a SUPER_ADMIN sees only their own company.
async function listOptions(actor) {
  const params = {};
  const scope = companyFilter(actor, "id", params);
  const { rows } = await db.query(`
    SELECT id AS "Id", name AS "Name", key AS "Key", city AS "City", country AS "Country",
      plan AS "Plan"
    FROM companies
    WHERE is_active AND NOT is_deleted AND ${scope}
    ORDER BY name`, params);
  return rows;
}

// Company keys are the codes people sign in with, matched in any case.
async function keyInUse(key) {
  const { rowCount } = await db.query(
    "SELECT id FROM companies WHERE lower(key) = lower(@key) AND NOT is_deleted",
    { key },
  );
  return rowCount > 0;
}

async function exists(id) {
  const { rowCount } = await db.query(
    "SELECT id FROM companies WHERE id = @id AND NOT is_deleted",
    { id },
  );
  return rowCount > 0;
}

// New companies start active (status 1). Returns the new id.
async function insert(fields) {
  const { rows } = await db.query(`
    INSERT INTO companies
      (name, key, logo_url, contact_email, contact_phone, address, city, country, plan,
       status, is_active, created_by, updated_by)
    VALUES
      (@name, @key, @logoUrl, @contactEmail, @contactPhone, @address, @city, @country, @plan,
       1, true, @actorId, @actorId)
    RETURNING id
  `, fields);
  return rows[0].id;
}

async function update(id, fields) {
  await db.query(`
    UPDATE companies SET
      name = @name,
      key = @key,
      logo_url = @logoUrl,
      contact_email = @contactEmail,
      contact_phone = @contactPhone,
      address = @address,
      city = @city,
      country = @country,
      is_active = @isActive,
      updated_at = now(),
      updated_by = @actorId
    WHERE id = @id
  `, { ...fields, isActive: toFlag(fields.isActive), id });
}

async function setActive(id, isActive, actorId) {
  await db.query(`
    UPDATE companies SET is_active = @isActive, updated_at = now(), updated_by = @actorId
    WHERE id = @id AND NOT is_deleted
  `, { id, isActive: toFlag(isActive, false), actorId });
}

async function softDelete(id, actorId) {
  await db.query(`
    UPDATE companies SET is_deleted = true, is_active = false,
      updated_at = now(), updated_by = @actorId
    WHERE id = @id
  `, { id, actorId });
}

module.exports = {
  list,
  findById,
  findWithHealth,
  seatUsage,
  pageCounts,
  listOptions,
  keyInUse,
  exists,
  insert,
  update,
  setActive,
  softDelete,
};
