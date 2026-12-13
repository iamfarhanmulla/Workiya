const db = require("../config/db");

const ROW_COLUMNS = "role_code AS \"roleCode\", module_key AS \"moduleKey\", actions, scope";

// The stored rows of one role in a company (read on every request of a Manager / Employee).
async function listForRole(companyId, roleCode) {
  const { rows } = await db.query(
    `
    SELECT ${ROW_COLUMNS} FROM role_permissions
    WHERE company_id = @companyId AND role_code = @roleCode AND NOT is_deleted`,
    { companyId, roleCode },
  );
  return rows;
}

// Every stored row of a company, for the Role access screen.
async function listForCompany(companyId, tx = db) {
  const { rows } = await tx.query(`
    SELECT ${ROW_COLUMNS} FROM role_permissions
    WHERE company_id = @companyId AND NOT is_deleted
    ORDER BY role_code, module_key`, { companyId });
  return rows;
}

// rows: [{ moduleKey, actions, scope }] for one role; each replaces that module's row.
async function saveRows(companyId, roleCode, rows, userId, tx = db) {
  if (rows.length === 0) return;
  await tx.query(`
    INSERT INTO role_permissions
      (company_id, role_code, module_key, actions, scope, created_by, updated_by)
    SELECT @companyId, @roleCode, r.module_key, string_to_array(r.actions, ',')::varchar(10)[],
      r.scope, @userId, @userId
    FROM unnest(@modules::varchar[], @actions::text[], @scopes::varchar[])
      AS r (module_key, actions, scope)
    ON CONFLICT (company_id, role_code, module_key) DO UPDATE SET
      actions = EXCLUDED.actions, scope = EXCLUDED.scope, is_deleted = false,
      updated_at = now(), updated_by = @userId
    WHERE role_permissions.actions IS DISTINCT FROM EXCLUDED.actions
      OR role_permissions.scope IS DISTINCT FROM EXCLUDED.scope
      OR role_permissions.is_deleted`, {
    companyId,
    roleCode,
    modules: rows.map((r) => r.moduleKey),
    actions: rows.map((r) => r.actions.join(",")),
    scopes: rows.map((r) => r.scope),
    userId,
  });
}

// Back to the defaults: the role's rows are soft-deleted (their history is kept).
async function resetRole(companyId, roleCode, userId, tx = db) {
  await tx.query(
    `
    UPDATE role_permissions SET is_deleted = true, updated_at = now(), updated_by = @userId
    WHERE company_id = @companyId AND role_code = @roleCode AND NOT is_deleted`,
    { companyId, roleCode, userId },
  );
}

// Some modules of a role back to the defaults (soft delete).
async function resetModules(companyId, roleCode, moduleKeys, userId, tx = db) {
  if (moduleKeys.length === 0) return;
  await tx.query(`
    UPDATE role_permissions SET is_deleted = true, updated_at = now(), updated_by = @userId
    WHERE company_id = @companyId AND role_code = @roleCode AND NOT is_deleted
      AND module_key = ANY(@moduleKeys::varchar[])`, {
    companyId, roleCode, moduleKeys, userId,
  });
}

module.exports = {
  listForRole, listForCompany, saveRows, resetRole, resetModules,
};
