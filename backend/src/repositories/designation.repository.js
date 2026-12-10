const db = require("../config/db");

const COLUMNS = `d.id, d.name, d.level, d.access_role,
  (SELECT count(*)::int FROM users u
    WHERE u.company_id = d.company_id AND u.designation_id = d.id AND NOT u.is_deleted)
    AS people_count`;

const LIVE = "d.company_id = @companyId AND NOT d.is_deleted";

// tx: the caller's transaction (withTransaction), or the pool when omitted.
async function list(companyId, tx = db) {
  const { rows } = await tx.query(
    `SELECT ${COLUMNS} FROM designations d WHERE ${LIVE} ORDER BY d.level, d.id`,
    { companyId },
  );
  return rows;
}

async function findById(companyId, id, tx = db) {
  const { rows } = await tx.query(
    `SELECT ${COLUMNS} FROM designations d WHERE d.id = @id AND ${LIVE}`,
    { companyId, id },
  );
  return rows[0] || null;
}

// New designations go to the bottom (highest level number).
async function insert(companyId, { name, accessRole }, userId, tx = db) {
  const { rows } = await tx.query(
    `INSERT INTO designations (company_id, name, level, access_role, created_by, updated_by)
     SELECT @companyId, @name,
       COALESCE((SELECT max(level) FROM designations
                 WHERE company_id = @companyId AND NOT is_deleted), 0) + 1,
       @accessRole, @userId, @userId
     RETURNING id`,
    {
      companyId, name, accessRole, userId,
    },
  );
  return rows[0].id;
}

async function update(companyId, id, { name, accessRole }, userId) {
  const { rowCount } = await db.query(
    `UPDATE designations SET name = @name, access_role = @accessRole,
       updated_at = now(), updated_by = @userId
     WHERE id = @id AND company_id = @companyId AND NOT is_deleted`,
    {
      companyId, id, name, accessRole, userId,
    },
  );
  return rowCount > 0;
}

// ids: every live designation of the company, top first; level = position.
async function reorder(companyId, ids, userId) {
  const { rowCount } = await db.query(
    `UPDATE designations d SET level = o.position, updated_at = now(), updated_by = @userId
     FROM unnest(@ids::int[]) WITH ORDINALITY AS o (id, position)
     WHERE d.id = o.id AND d.company_id = @companyId AND NOT d.is_deleted`,
    { companyId, ids, userId },
  );
  return rowCount;
}

async function softDelete(companyId, id, userId) {
  const { rowCount } = await db.query(
    `UPDATE designations SET is_deleted = true, updated_at = now(), updated_by = @userId
     WHERE id = @id AND company_id = @companyId AND NOT is_deleted`,
    { companyId, id, userId },
  );
  return rowCount > 0;
}

module.exports = {
  list, findById, insert, update, reorder, softDelete,
};
