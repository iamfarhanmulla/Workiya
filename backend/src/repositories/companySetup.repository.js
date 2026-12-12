const db = require("../config/db");

const SETUP_COLUMNS = "industry, feature_territory, feature_team_levels, feature_categories";

// tx: the caller's transaction (withTransaction), or the pool when omitted.
async function find(companyId, tx = db) {
  const { rows } = await tx.query(
    `SELECT ${SETUP_COLUMNS} FROM companies WHERE id = @companyId AND NOT is_deleted`,
    { companyId },
  );
  return rows[0] || null;
}

// features: { territory, teamLevels, categories }; a missing key keeps the stored value.
async function save(companyId, { industry, features }, userId, tx = db) {
  const { rows } = await tx.query(
    `UPDATE companies SET
       industry = COALESCE(@industry, industry),
       feature_territory = COALESCE(@territory, feature_territory),
       feature_team_levels = COALESCE(@teamLevels, feature_team_levels),
       feature_categories = COALESCE(@categories, feature_categories),
       updated_at = now(), updated_by = @userId
     WHERE id = @companyId AND NOT is_deleted
     RETURNING ${SETUP_COLUMNS}`,
    {
      companyId,
      userId,
      industry: industry ?? null,
      territory: features?.territory ?? null,
      teamLevels: features?.teamLevels ?? null,
      categories: features?.categories ?? null,
    },
  );
  return rows[0] || null;
}

// Clients that have no type yet get the given one (after a template adds the first types).
async function typeUntypedAccounts(companyId, clientTypeId, userId, tx = db) {
  const { rowCount } = await tx.query(
    `UPDATE accounts SET client_type_id = @clientTypeId, updated_at = now(), updated_by = @userId
     WHERE company_id = @companyId AND client_type_id IS NULL AND NOT is_deleted`,
    { companyId, clientTypeId, userId },
  );
  return rowCount;
}

module.exports = { find, save, typeUntypedAccounts };
