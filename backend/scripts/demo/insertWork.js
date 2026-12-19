const { MARK, lower } = require("./load");
const { DEMO_VISIT_TYPE } = require("./remove");
const { VISIT_TYPE_NAMES } = require("./names");

// Writes the demo clients, their assignments, the visits and the visit reports inside the
// caller's transaction. Ids are reserved from each table's identity sequence first, so the
// visits and reports can be written in one statement each and still point at each other.

const REJECT_COMMENT = "Please add what was discussed and submit again.";

async function reserveIds(tx, table, count) {
  if (count === 0) return [];
  const { rows } = await tx.query(`
    SELECT nextval(pg_get_serial_sequence(@table, 'id'))::int AS id
    FROM generate_series(1, @count::int)`, { table, count });
  return rows.map((row) => row.id);
}

// The company's first active visit type, or a new one (code DEMO_VISIT, removed with the
// demo data) when it has none.
async function ensureVisitType(tx, companyId, industry, lookups) {
  if (lookups.activityTypeId) return lookups.activityTypeId;
  const { rows } = await tx.query(`
    INSERT INTO activity_types (company_id, code, name, requires_check_in)
    VALUES (@companyId, @code, @name, true)
    RETURNING id`, {
    companyId, code: DEMO_VISIT_TYPE, name: VISIT_TYPE_NAMES[industry] ?? "Visit",
  });
  return rows[0].id;
}

function classification(lookups, client) {
  const typeId = client.typeCode ? lookups.clientTypes.get(client.typeCode) ?? null : null;
  const categoryId = typeId && client.categoryName
    ? lookups.categories.get(`${typeId}:${lower(client.categoryName)}`) ?? null : null;
  return { client_type_id: typeId, category_id: categoryId };
}

// Returns the client ids in plan order.
async function insertClients(tx, ctx, plan, place) {
  const ids = await reserveIds(tx, "accounts", plan.clients.length);
  const untagged = new Set(plan.clientLocations ? plan.clientLocations.untaggedKeys : []);
  const rows = plan.clients.map((c, i) => ({
    id: ids[i],
    name: c.name,
    phone: c.phone,
    address: c.address,
    city: c.city,
    state: c.state,
    latitude: untagged.has(c.key) ? null : c.latitude,
    longitude: untagged.has(c.key) ? null : c.longitude,
    extra_fields: c.extraFields,
    area_id: place.areaOf(c),
    age_days: c.ageDays,
    ...classification(ctx.lookups, c),
  }));
  await tx.query(`
    INSERT INTO accounts
      (id, company_id, name, phone_number, address, city, state, country, latitude, longitude,
       notes, extra_fields, client_type_id, category_id, area_id, created_at, created_by,
       updated_by)
    SELECT r.id, @companyId, r.name, r.phone, r.address, r.city, r.state, 'India', r.latitude,
           r.longitude, @mark, r.extra_fields, r.client_type_id, r.category_id, r.area_id,
           now() - r.age_days * interval '1 day', @userId, @userId
    FROM jsonb_to_recordset(@rows::jsonb) AS r (id int, name text, phone text, address text,
      city text, state text, latitude numeric, longitude numeric, extra_fields jsonb,
      client_type_id int, category_id int, area_id int, age_days int)`, {
    companyId: ctx.company.id,
    mark: MARK,
    userId: ctx.userIds.get("m0"),
    rows: JSON.stringify(rows),
  });
  return ids;
}

async function insertAssignments(tx, ctx, plan, clientIds) {
  // The category gives the monthly target; without a stored category the assignment has to.
  const rows = plan.clients.map((c, i) => ({
    account_id: clientIds[i],
    user_id: ctx.userIds.get(c.repKey),
    visits: c.assignmentVisits
      ?? (classification(ctx.lookups, c).category_id ? null : c.visitsPerMonth),
    age_days: c.ageDays,
  }));
  await tx.query(`
    INSERT INTO account_assignments
      (company_id, account_id, user_id, visits_per_month, source, created_at, created_by,
       updated_by)
    SELECT @companyId, r.account_id, r.user_id, r.visits, 'MANUAL',
           now() - r.age_days * interval '1 day', @userId, @userId
    FROM jsonb_to_recordset(@rows::jsonb)
      AS r (account_id int, user_id int, visits smallint, age_days int)`, {
    companyId: ctx.company.id, userId: ctx.userIds.get("m0"), rows: JSON.stringify(rows),
  });
  return rows.length;
}

module.exports = {
  reserveIds, ensureVisitType, insertClients, insertAssignments, classification, REJECT_COMMENT,
};
