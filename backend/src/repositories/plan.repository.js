const db = require("../config/db");

const PLAN_COLUMNS = `
  p.id, p.code, p.name, p.description, p.price_per_user AS "pricePerUser", p.currency,
  p.user_limit AS "userLimit", p.sort_order AS "sortOrder", p.is_active AS "isActive",
  COALESCE((SELECT array_agg(pm.module_key ORDER BY pm.module_key)
    FROM plan_modules pm WHERE pm.plan_id = p.id), '{}') AS modules`;

// Every plan, with its modules and how many companies use it.
async function list() {
  const { rows } = await db.query(`
    SELECT ${PLAN_COLUMNS},
      (SELECT count(*)::int FROM companies c
        WHERE c.plan = p.code AND NOT c.is_deleted) AS "companyCount"
    FROM plans p
    WHERE NOT p.is_deleted
    ORDER BY p.sort_order, p.name`, {});
  return rows;
}

async function findByCode(code, tx = db) {
  const { rows } = await tx.query(
    `SELECT ${PLAN_COLUMNS} FROM plans p WHERE p.code = @code AND NOT p.is_deleted`,
    { code },
  );
  return rows[0] || null;
}

async function findById(id, tx = db) {
  const { rows } = await tx.query(
    `SELECT ${PLAN_COLUMNS} FROM plans p WHERE p.id = @id AND NOT p.is_deleted`,
    { id },
  );
  return rows[0] || null;
}

async function codeInUse(code, tx = db) {
  const { rowCount } = await tx.query("SELECT id FROM plans WHERE code = @code", { code });
  return rowCount > 0;
}

// fields: { code, name, description, pricePerUser, userLimit }. New plans go last.
async function insert(fields, userId, tx = db) {
  const { rows } = await tx.query(`
    INSERT INTO plans
      (code, name, description, price_per_user, user_limit, sort_order, created_by, updated_by)
    VALUES (@code, @name, @description, @pricePerUser, @userLimit,
      (SELECT COALESCE(max(sort_order), 0) + 1 FROM plans), @userId, @userId)
    RETURNING id`, { ...fields, userId });
  return rows[0].id;
}

async function update(id, fields, userId, tx = db) {
  await tx.query(`
    UPDATE plans SET
      name = @name, description = @description, price_per_user = @pricePerUser,
      user_limit = @userLimit, is_active = @isActive, updated_at = now(), updated_by = @userId
    WHERE id = @id AND NOT is_deleted`, { ...fields, id, userId });
}

// plan_modules is a plain link table: the plan's list is replaced as a whole (the change is
// in audit_logs with the old and new lists).
async function replaceModules(planId, keys, userId, tx = db) {
  await tx.query("DELETE FROM plan_modules WHERE plan_id = @planId", { planId });
  if (keys.length === 0) return;
  await tx.query(`
    INSERT INTO plan_modules (plan_id, module_key, created_by)
    SELECT @planId, key, @userId FROM unnest(@keys::varchar[]) AS key`, { planId, keys, userId });
}

module.exports = {
  list, findByCode, findById, codeInUse, insert, update, replaceModules,
};
