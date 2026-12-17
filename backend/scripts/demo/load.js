// Reads what the demo data seeder needs to know about a company. Every query is parameterised.
// q: src/config/db or a transaction from db.withTransaction.

const MARK = "DEMO_DATA";

// The company's name, key, time zone, industry and features, its local date and time now,
// and how much demo data it already has. Null when the company does not exist.
async function loadCompany(q, companyId) {
  const { rows } = await q.query(`
    SELECT c.id, c.name, c.key, c.time_zone, c.industry,
           c.feature_territory, c.feature_categories,
           to_char(now() AT TIME ZONE c.time_zone, 'YYYY-MM-DD') AS today,
           (EXTRACT(HOUR FROM now() AT TIME ZONE c.time_zone) * 60
             + EXTRACT(MINUTE FROM now() AT TIME ZONE c.time_zone))::int AS now_minutes,
           (SELECT count(*)::int FROM users u
             WHERE u.company_id = c.id AND u.remarks = @mark) AS demo_users,
           (SELECT count(*)::int FROM accounts a
             WHERE a.company_id = c.id AND a.notes = @mark) AS demo_clients
    FROM companies c
    WHERE c.id = @companyId AND NOT c.is_deleted`, { companyId, mark: MARK });
  return rows[0] || null;
}

// Usernames and emails (lower case) of the company's other people: demo users are replaced on
// every run, so their names are free again.
async function loadTaken(q, companyId) {
  const { rows } = await q.query(`
    SELECT lower(username) AS username, lower(email::text) AS email
    FROM users
    WHERE company_id = @companyId AND NOT is_deleted AND remarks IS DISTINCT FROM @mark`, {
    companyId, mark: MARK,
  });
  return {
    usernames: new Set(rows.map((row) => row.username)),
    emails: new Set(rows.filter((row) => row.email).map((row) => row.email)),
  };
}

const lower = (text) => String(text).trim().toLowerCase();

// Ids the inserts need: roles, designations, client types and categories, the company's own
// areas (when it has a territory already) and its first active visit type.
async function loadLookups(q, companyId) {
  const params = { companyId };
  const [roles, designations, types, categories, areas, visitTypes] = [
    await q.query("SELECT id, code FROM roles WHERE NOT is_deleted", params),
    await q.query(`SELECT id, name FROM designations
      WHERE company_id = @companyId AND NOT is_deleted`, params),
    await q.query(`SELECT id, code FROM client_types
      WHERE company_id = @companyId AND NOT is_deleted AND is_active`, params),
    await q.query(`SELECT id, client_type_id, name FROM client_categories
      WHERE company_id = @companyId AND NOT is_deleted`, params),
    await q.query(`SELECT id, branch_id FROM areas
      WHERE company_id = @companyId AND NOT is_deleted AND is_active ORDER BY id`, params),
    await q.query(`SELECT id FROM activity_types
      WHERE company_id = @companyId AND NOT is_deleted AND is_active ORDER BY id LIMIT 1`, params),
  ].map((result) => result.rows);
  return {
    roles: Object.fromEntries(roles.map((r) => [r.code, r.id])),
    designations: new Map(designations.map((d) => [lower(d.name), d.id])),
    clientTypes: new Map(types.map((t) => [t.code, t.id])),
    categories: new Map(categories.map((c) => [`${c.client_type_id}:${lower(c.name)}`, c.id])),
    areas,
    activityTypeId: visitTypes[0]?.id ?? null,
  };
}

module.exports = {
  MARK, loadCompany, loadTaken, loadLookups, lower,
};
