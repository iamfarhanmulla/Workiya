const { inSequence } = require("./insertPeople");

// Places the demo team and clients in the company's territory when the feature is on:
// - the company already has areas: demo clients are spread over them (nothing new is made);
// - otherwise the plan's branch cities and areas are created (created_by = the top demo
//   manager, which is how --remove recognises them) and each rep covers their area.
// Returns { areaOf(item), branchOf(item), createdAreas } where item has { branch, area }.

const NONE = Object.freeze({ areaOf: () => null, branchOf: () => null, createdAreas: 0 });

function slotsOf(territory) {
  return territory.flatMap((branch, b) => branch.areas.map((_, a) => `${b}:${a}`));
}

function useExisting(territory, areas) {
  const byKey = new Map(slotsOf(territory).map((key, i) => [key, areas[i % areas.length]]));
  const at = (item) => byKey.get(`${item.branch}:${item.area ?? 0}`);
  return {
    areaOf: (item) => at(item).id, branchOf: (item) => at(item).branch_id, createdAreas: 0,
  };
}

async function insertBranch(tx, companyId, branch, userId) {
  const params = {
    companyId, name: branch.city, state: branch.state, userId,
  };
  const inserted = await tx.query(`
    INSERT INTO branches (company_id, name, state, created_by, updated_by)
    VALUES (@companyId, @name, @state, @userId, @userId)
    ON CONFLICT (company_id, lower(name)) WHERE NOT is_deleted DO NOTHING
    RETURNING id`, params);
  if (inserted.rows[0]) return inserted.rows[0].id;
  const existing = await tx.query(`
    SELECT id FROM branches
    WHERE company_id = @companyId AND lower(name) = lower(@name) AND NOT is_deleted`, params);
  return existing.rows[0].id;
}

async function createTerritory(tx, companyId, territory, userId) {
  const branchIds = await inSequence(territory, (b) => insertBranch(tx, companyId, b, userId));
  const rows = territory.flatMap((branch, b) => branch.areas.map((name, a) => ({
    key: `${b}:${a}`,
    branch_id: branchIds[b],
    name,
    area_type: a === 2 ? "DAY_TRIP" : "LOCAL",
    distance_km: a === 2 ? 48 : 4 + a * 6,
  })));
  const { rows: created } = await tx.query(`
    INSERT INTO areas (company_id, branch_id, name, area_type, distance_km, created_by, updated_by)
    SELECT @companyId, r.branch_id, r.name, r.area_type, r.distance_km, @userId, @userId
    FROM jsonb_to_recordset(@rows::jsonb)
      AS r (key text, branch_id int, name text, area_type text, distance_km numeric)
    RETURNING id, branch_id, name`, { companyId, userId, rows: JSON.stringify(rows) });
  const idOf = new Map(created.map((area) => [`${area.branch_id}:${area.name}`, area.id]));
  const byKey = new Map(rows.map((r) => [r.key, idOf.get(`${r.branch_id}:${r.name}`)]));
  return {
    areaOf: (item) => byKey.get(`${item.branch}:${item.area ?? 0}`),
    branchOf: (item) => branchIds[item.branch],
    createdAreas: created.length,
  };
}

async function linkPeople(tx, companyId, plan, ids, place) {
  const staff = [...plan.managers, ...plan.reps];
  const branches = staff.map((p) => ({ user_id: ids.get(p.key), branch_id: place.branchOf(p) }));
  await tx.query(`
    UPDATE users u SET branch_id = r.branch_id
    FROM jsonb_to_recordset(@rows::jsonb) AS r (user_id int, branch_id int)
    WHERE u.id = r.user_id AND u.company_id = @companyId`, {
    companyId, rows: JSON.stringify(branches),
  });
  if (place.createdAreas === 0) return;
  const covers = plan.reps.map((rep) => ({
    user_id: ids.get(rep.key), area_id: place.areaOf(rep),
  }));
  await tx.query(`
    INSERT INTO area_assignments (company_id, area_id, user_id, created_by, updated_by)
    SELECT @companyId, r.area_id, r.user_id, @userId, @userId
    FROM jsonb_to_recordset(@rows::jsonb) AS r (user_id int, area_id int)`, {
    companyId, userId: ids.get("m0"), rows: JSON.stringify(covers),
  });
}

// company: loadCompany row; lookups: loadLookups result; ids: Map(plan key -> user id).
async function placeTerritory(tx, { company, lookups }, plan, ids) {
  if (!company.feature_territory) return NONE;
  const place = lookups.areas.length > 0
    ? useExisting(plan.territory, lookups.areas)
    : await createTerritory(tx, company.id, plan.territory, ids.get("m0"));
  await linkPeople(tx, company.id, plan, ids, place);
  return place;
}

module.exports = { placeTerritory };
