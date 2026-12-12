const db = require("../config/db");

const TYPE_COLUMNS = `t.id, t.code, t.singular, t.plural, t.icon, t.sort_order,
  (SELECT count(*)::int FROM accounts a
    WHERE a.company_id = t.company_id AND a.client_type_id = t.id AND NOT a.is_deleted)
    AS client_count`;

const CATEGORY_COLUMNS = `c.id, c.client_type_id, c.name, c.visits_per_month, c.color,
  c.sort_order,
  (SELECT count(*)::int FROM accounts a
    WHERE a.company_id = c.company_id AND a.category_id = c.id AND NOT a.is_deleted)
    AS client_count`;

// tx: the caller's transaction (withTransaction), or the pool when omitted.
async function listTypes(companyId, tx = db) {
  const { rows } = await tx.query(
    `SELECT ${TYPE_COLUMNS} FROM client_types t
     WHERE t.company_id = @companyId AND NOT t.is_deleted AND t.is_active
     ORDER BY t.sort_order, t.id`,
    { companyId },
  );
  return rows;
}

async function listCategories(companyId, tx = db) {
  const { rows } = await tx.query(
    `SELECT ${CATEGORY_COLUMNS} FROM client_categories c
     WHERE c.company_id = @companyId AND NOT c.is_deleted
     ORDER BY c.client_type_id, c.sort_order, c.id`,
    { companyId },
  );
  return rows;
}

async function findType(companyId, id, tx = db) {
  const { rows } = await tx.query(
    `SELECT ${TYPE_COLUMNS} FROM client_types t
     WHERE t.id = @id AND t.company_id = @companyId AND NOT t.is_deleted`,
    { companyId, id },
  );
  return rows[0] || null;
}

async function findCategory(companyId, id, tx = db) {
  const { rows } = await tx.query(
    `SELECT ${CATEGORY_COLUMNS} FROM client_categories c
     WHERE c.id = @id AND c.company_id = @companyId AND NOT c.is_deleted`,
    { companyId, id },
  );
  return rows[0] || null;
}

// type: { code, singular, plural, icon }; new types go last.
async function insertType(companyId, type, userId, tx = db) {
  const { rows } = await tx.query(
    `INSERT INTO client_types
       (company_id, code, singular, plural, icon, sort_order, created_by, updated_by)
     SELECT @companyId, @code, @singular, @plural, @icon,
       COALESCE((SELECT max(sort_order) FROM client_types
                 WHERE company_id = @companyId AND NOT is_deleted), 0) + 1,
       @userId, @userId
     RETURNING id`,
    {
      companyId,
      userId,
      code: type.code,
      singular: type.singular,
      plural: type.plural,
      icon: type.icon ?? null,
    },
  );
  return rows[0].id;
}

async function updateType(companyId, id, type, userId) {
  const { rowCount } = await db.query(
    `UPDATE client_types SET singular = @singular, plural = @plural, icon = @icon,
       updated_at = now(), updated_by = @userId
     WHERE id = @id AND company_id = @companyId AND NOT is_deleted`,
    {
      companyId,
      id,
      userId,
      singular: type.singular,
      plural: type.plural,
      icon: type.icon ?? null,
    },
  );
  return rowCount > 0;
}

async function softDeleteType(companyId, id, userId) {
  return db.withTransaction(async (tx) => {
    await tx.query(
      `UPDATE client_categories SET is_deleted = true, updated_at = now(), updated_by = @userId
       WHERE client_type_id = @id AND company_id = @companyId AND NOT is_deleted`,
      { companyId, id, userId },
    );
    const { rowCount } = await tx.query(
      `UPDATE client_types SET is_deleted = true, updated_at = now(), updated_by = @userId
       WHERE id = @id AND company_id = @companyId AND NOT is_deleted`,
      { companyId, id, userId },
    );
    return rowCount > 0;
  });
}

// category: { name, visitsPerMonth, color }; new categories go last within their type.
async function insertCategory(companyId, clientTypeId, category, userId, tx = db) {
  const { rows } = await tx.query(
    `INSERT INTO client_categories (company_id, client_type_id, name, visits_per_month, color,
       sort_order, created_by, updated_by)
     SELECT @companyId, @clientTypeId, @name, @visitsPerMonth, @color,
       COALESCE((SELECT max(sort_order) FROM client_categories
                 WHERE client_type_id = @clientTypeId AND NOT is_deleted), 0) + 1,
       @userId, @userId
     RETURNING id`,
    {
      companyId,
      clientTypeId,
      userId,
      name: category.name,
      visitsPerMonth: category.visitsPerMonth ?? null,
      color: category.color ?? null,
    },
  );
  return rows[0].id;
}

async function updateCategory(companyId, id, category, userId) {
  const { rowCount } = await db.query(
    `UPDATE client_categories SET name = @name, visits_per_month = @visitsPerMonth,
       color = @color, updated_at = now(), updated_by = @userId
     WHERE id = @id AND company_id = @companyId AND NOT is_deleted`,
    {
      companyId,
      id,
      userId,
      name: category.name,
      visitsPerMonth: category.visitsPerMonth ?? null,
      color: category.color ?? null,
    },
  );
  return rowCount > 0;
}

async function softDeleteCategory(companyId, id, userId) {
  const { rowCount } = await db.query(
    `UPDATE client_categories SET is_deleted = true, updated_at = now(), updated_by = @userId
     WHERE id = @id AND company_id = @companyId AND NOT is_deleted`,
    { companyId, id, userId },
  );
  return rowCount > 0;
}

module.exports = {
  listTypes,
  listCategories,
  findType,
  findCategory,
  insertType,
  updateType,
  softDeleteType,
  insertCategory,
  updateCategory,
  softDeleteCategory,
};
