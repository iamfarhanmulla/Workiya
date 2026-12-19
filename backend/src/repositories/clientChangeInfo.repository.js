const db = require("../config/db");
const { userNameSql } = require("./activity.repository");

// What an approver sees next to a request: possible duplicates, the planned visits a change
// touches, the category's monthly visits, the client's recent visits and names for ids.

// Possible duplicates of a client: the same phone number (last 10 digits) anywhere in the
// company, or a similar name (pg_trgm) of the same client type. Listed and waiting clients
// only. -> [{ id, name, phone_number, category_name, area_name, same_phone, score,
// visits_this_month, owner_name }].
async function candidates(companyId, input, limit) {
  const { rows } = await db.query(`
    WITH c AS (SELECT time_zone FROM companies WHERE id = @companyId),
    found AS (
      SELECT a.id, a.name, a.phone_number, a.category_id, a.area_id,
        (@phone::text <> '' AND right(regexp_replace(COALESCE(a.phone_number, ''), '\\D', '',
          'g'), 10) = @phone::text) AS same_phone,
        similarity(lower(a.name), lower(@name::text)) AS score
      FROM accounts a
      WHERE a.company_id = @companyId AND NOT a.is_deleted
        AND a.list_status IN ('LISTED', 'PENDING')
        AND (@excludeId::int IS NULL OR a.id <> @excludeId::int)
    )
    SELECT f.id, f.name, f.phone_number, f.same_phone, f.score, cat.name AS category_name,
      ar.name AS area_name,
      (SELECT count(*)::int FROM activities x, c
        WHERE x.company_id = @companyId AND x.account_id = f.id AND NOT x.is_deleted
          AND x.status = 'Completed'
          AND date_trunc('month', x.completed_at AT TIME ZONE c.time_zone)
            = date_trunc('month', now() AT TIME ZONE c.time_zone)) AS visits_this_month,
      (SELECT ${userNameSql("u")} FROM account_assignments aa
        JOIN users u ON u.id = aa.user_id
        WHERE aa.account_id = f.id AND NOT aa.is_deleted ORDER BY aa.id LIMIT 1) AS owner_name
    FROM found f
    JOIN accounts a ON a.id = f.id
    LEFT JOIN client_categories cat ON cat.id = f.category_id
    LEFT JOIN areas ar ON ar.id = f.area_id
    WHERE f.same_phone OR (f.score >= @minScore
      AND (@clientTypeId::int IS NULL OR a.client_type_id = @clientTypeId::int))
    ORDER BY f.same_phone DESC, (f.area_id = @areaId::int) DESC NULLS LAST, f.score DESC, f.id
    LIMIT @limit`, {
    companyId,
    name: input.name || "",
    phone: input.phone || "",
    areaId: input.areaId ?? null,
    clientTypeId: input.clientTypeId ?? null,
    excludeId: input.excludeAccountId ?? null,
    minScore: input.minScore,
    limit,
  });
  return rows;
}

// Dates of the client's visits still to come (not done, not cancelled), in order.
async function futureVisitDates(companyId, accountId) {
  const { rows } = await db.query(`
    SELECT to_char(x.due_at AT TIME ZONE c.time_zone, 'YYYY-MM-DD') AS date
    FROM activities x JOIN companies c ON c.id = x.company_id
    WHERE x.company_id = @companyId AND x.account_id = @accountId AND NOT x.is_deleted
      AND x.status IN ('Pending', 'InProgress') AND x.due_at >= now()
    ORDER BY x.due_at, x.id`, { companyId, accountId });
  return rows;
}

// Completed visits of the client in the last 6 months, and in how many months.
async function visitStats(companyId, accountId) {
  const { rows } = await db.query(`
    SELECT count(*)::int AS visits,
      count(DISTINCT date_trunc('month', x.completed_at AT TIME ZONE c.time_zone))::int AS months
    FROM activities x JOIN companies c ON c.id = x.company_id
    WHERE x.company_id = @companyId AND x.account_id = @accountId AND NOT x.is_deleted
      AND x.status = 'Completed' AND x.completed_at >= now() - interval '6 months'`, {
    companyId, accountId,
  });
  return rows[0] || { visits: 0, months: 0 };
}

// Names of client types, categories and areas by id: { types, categories, areas } maps.
async function labels(companyId, ids) {
  const { rows } = await db.query(`
    SELECT 'types' AS kind, id, singular AS name FROM client_types
      WHERE company_id = @companyId AND id = ANY(@typeIds::int[])
    UNION ALL
    SELECT 'categories', id, name FROM client_categories
      WHERE company_id = @companyId AND id = ANY(@categoryIds::int[])
    UNION ALL
    SELECT 'areas', id, name FROM areas
      WHERE company_id = @companyId AND id = ANY(@areaIds::int[])`, {
    companyId,
    typeIds: ids.types || [],
    categoryIds: ids.categories || [],
    areaIds: ids.areas || [],
  });
  const maps = { types: new Map(), categories: new Map(), areas: new Map() };
  rows.forEach((r) => maps[r.kind].set(r.id, r.name));
  return maps;
}

// Monthly visits of a category (null when it has none or no category).
async function categoryVisits(companyId, categoryId) {
  if (!categoryId) return null;
  const { rows } = await db.query(`
    SELECT visits_per_month FROM client_categories
    WHERE company_id = @companyId AND id = @categoryId`, { companyId, categoryId });
  return rows[0] ? rows[0].visits_per_month ?? null : null;
}

module.exports = {
  candidates, futureVisitDates, visitStats, labels, categoryVisits,
};
