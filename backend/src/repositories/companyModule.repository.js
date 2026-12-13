const db = require("../config/db");

const STATE_COLUMNS = `
    c.id AS "companyId", c.plan AS "planCode", c.feature_territory AS "featureTerritory",
      c.feature_team_levels AS "featureTeamLevels",
      p.name AS "planName", p.description AS "planDescription",
      p.price_per_user AS "planPricePerUser", p.user_limit AS "planUserLimit",
      COALESCE((SELECT array_agg(pm.module_key) FROM plan_modules pm
        WHERE pm.plan_id = p.id), '{}') AS "planModules",
      COALESCE((SELECT json_object_agg(cm.module_key, cm.enabled) FROM company_modules cm
        WHERE cm.company_id = c.id AND NOT cm.is_deleted), '{}') AS choices`;

// The same for every company, for the Super Admin's lists.
async function loadAllStates() {
  const { rows } = await db.query(`
    SELECT ${STATE_COLUMNS}
    FROM companies c
    LEFT JOIN plans p ON p.code = c.plan AND NOT p.is_deleted
    WHERE NOT c.is_deleted`, {});
  return rows;
}

// Everything needed to work out a company's modules, in one read: its plan, the plan's
// modules, the company's own choices and the two feature columns.
async function loadState(companyId, tx = db) {
  const { rows } = await tx.query(`
    SELECT c.plan AS "planCode", c.feature_territory AS "featureTerritory",
      c.feature_team_levels AS "featureTeamLevels",
      p.name AS "planName", p.description AS "planDescription",
      p.price_per_user AS "planPricePerUser", p.user_limit AS "planUserLimit",
      COALESCE((SELECT array_agg(pm.module_key) FROM plan_modules pm
        WHERE pm.plan_id = p.id), '{}') AS "planModules",
      COALESCE((SELECT json_object_agg(cm.module_key, cm.enabled) FROM company_modules cm
        WHERE cm.company_id = c.id AND NOT cm.is_deleted), '{}') AS choices
    FROM companies c
    LEFT JOIN plans p ON p.code = c.plan AND NOT p.is_deleted
    WHERE c.id = @companyId AND NOT c.is_deleted`, { companyId });
  return rows[0] || null;
}

// choices: { MODULE_KEY: boolean }. Inserts or updates one row per module.
async function saveChoices(companyId, choices, userId, tx = db) {
  const keys = Object.keys(choices);
  if (keys.length === 0) return;
  await tx.query(`
    INSERT INTO company_modules (company_id, module_key, enabled, created_by, updated_by)
    SELECT @companyId, k.key, k.enabled, @userId, @userId
    FROM unnest(@keys::varchar[], @values::boolean[]) AS k (key, enabled)
    ON CONFLICT (company_id, module_key) DO UPDATE SET
      enabled = EXCLUDED.enabled, is_deleted = false, updated_at = now(), updated_by = @userId
    WHERE company_modules.enabled IS DISTINCT FROM EXCLUDED.enabled
      OR company_modules.is_deleted`, {
    companyId, keys, values: keys.map((k) => choices[k]), userId,
  });
}

async function setPlan(companyId, planCode, userId, tx = db) {
  await tx.query(`
    UPDATE companies SET plan = @planCode, updated_at = now(), updated_by = @userId
    WHERE id = @companyId AND NOT is_deleted`, { companyId, planCode, userId });
}

module.exports = {
  loadState, loadAllStates, saveChoices, setPlan,
};
