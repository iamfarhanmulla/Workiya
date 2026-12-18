const { ensureDefaults } = require("../../src/repositories/dayRules.repository");
const tourActivities = require("../../src/repositories/tourActivities.repository");
const { inSequence } = require("./insertPeople");
const { insertTourExtras, localAt } = require("./insertTourExtras");

// Writes the demo monthly plans (scripts/demo/tourPrograms.js): the plans, their days with
// areas (the clients' areas) and clients, this month's planned visits linked to their plan
// day, planned visits for next month's approved plans (the product's own repository, like an
// approval does), then comments, change requests and events (insertTourExtras.js).

const PROGRAMS_SQL = `
  INSERT INTO tour_programs
    (company_id, user_id, plan_month, status, submitted_at, review_opened_at, reviewed_by,
     reviewed_at, review_note, created_at, created_by, updated_by)
  SELECT @companyId, r.user_id, r.plan_month, r.status,
    ${localAt("r.sent_day", "r.sent_min")}, ${localAt("r.open_day", "r.open_min")},
    r.reviewer, ${localAt("r.review_day", "r.review_min")}, r.review_note,
    COALESCE(${localAt("r.created_day", "r.created_min")}, now()), r.user_id, r.user_id
  FROM jsonb_to_recordset(@rows::jsonb) AS r (user_id int, plan_month date, status text,
    sent_day date, sent_min int, open_day date, open_min int, reviewer int, review_day date,
    review_min int, review_note text, created_day date, created_min int)
  RETURNING id, user_id, to_char(plan_month, 'YYYY-MM') AS month`;

const DAYS_SQL = `
  INSERT INTO tour_program_days
    (company_id, tour_program_id, work_date, day_type_id, joint_user_id, created_by, updated_by)
  SELECT @companyId, r.program_id, r.day, @dayTypeId, r.joint_user_id, r.user_id, r.user_id
  FROM jsonb_to_recordset(@rows::jsonb)
    AS r (program_id int, day date, joint_user_id int, user_id int)
  RETURNING id, tour_program_id, to_char(work_date, 'YYYY-MM-DD') AS work_date`;

const LINKS_SQL = (table, column, extra = "") => `
  INSERT INTO ${table} (company_id, tour_program_day_id, ${column}${extra}, created_by,
    updated_by)
  SELECT @companyId, r.day_id, r.ref_id${extra ? ", r.sort_order" : ""}, r.user_id, r.user_id
  FROM jsonb_to_recordset(@rows::jsonb)
    AS r (day_id int, ref_id int, sort_order int, user_id int)`;

// This month's planned visits point at the plan day of their client and date.
const LINK_VISITS_SQL = `
  UPDATE activities a SET tour_program_day_id = d.id
  FROM tour_program_days d
  JOIN tour_programs tp ON tp.id = d.tour_program_id
  JOIN tour_program_day_clients dc ON dc.tour_program_day_id = d.id
  WHERE d.company_id = @companyId AND tp.id = ANY(@programIds::int[])
    AND a.company_id = d.company_id AND a.assigned_to = tp.user_id
    AND a.account_id = dc.account_id AND a.source = 'PLAN' AND NOT a.is_deleted
    AND (a.due_at AT TIME ZONE @timeZone)::date = d.work_date`;

const RULES_SQL = `
  INSERT INTO tour_program_rules (company_id, min_visits_per_day, created_by, updated_by)
  VALUES (@companyId, @minVisitsPerDay, @userId, @userId)
  ON CONFLICT (company_id) DO NOTHING`;

// The company's built-in field day type: { id, name } (made first when it has none).
async function fieldDayType(tx, companyId) {
  await ensureDefaults(companyId, tx);
  const { rows } = await tx.query(`
    SELECT id, name FROM day_types
    WHERE company_id = @companyId AND code = 'FIELD' AND NOT is_deleted`, { companyId });
  return rows[0] ?? { id: null, name: null };
}

const dayParts = (time, prefix) => ({
  [`${prefix}_day`]: time ? time.date : null, [`${prefix}_min`]: time ? time.minutes : null,
});

function programRows(ctx, tours) {
  return tours.programs.map((p) => ({
    user_id: ctx.userIds.get(p.repKey),
    plan_month: `${p.month}-01`,
    status: p.status,
    ...dayParts(p.submitted, "sent"),
    ...dayParts(p.opened, "open"),
    reviewer: p.reviewed ? ctx.userIds.get(p.reviewedByKey) ?? null : null,
    ...dayParts(p.reviewed, "review"),
    review_note: p.reviewNote,
    ...dayParts(p.created, "created"),
  }));
}

// Returns { programOf(repKey, month) -> id, dayOf(repKey, date) -> id, programIds }.
async function insertPlans(tx, ctx, tours, dayTypeId) {
  const companyId = ctx.company.id;
  const { rows } = await tx.query(PROGRAMS_SQL, {
    companyId, timeZone: ctx.company.time_zone, rows: JSON.stringify(programRows(ctx, tours)),
  });
  const programIds = new Map(rows.map((r) => [`${r.user_id}:${r.month}`, r.id]));
  const programOf = (repKey, month) => programIds.get(`${ctx.userIds.get(repKey)}:${month}`);
  const days = tours.programs.flatMap((p) => p.days.map((d) => ({
    program_id: programOf(p.repKey, p.month),
    day: d.date,
    joint_user_id: d.jointKey ? ctx.userIds.get(d.jointKey) ?? null : null,
    user_id: ctx.userIds.get(p.repKey),
  }))).filter((d) => d.program_id);
  const written = days.length === 0 ? { rows: [] }
    : await tx.query(DAYS_SQL, { companyId, dayTypeId, rows: JSON.stringify(days) });
  const dayIds = new Map(written.rows.map((r) => [`${r.tour_program_id}:${r.work_date}`, r.id]));
  return {
    programOf,
    dayOf: (repKey, month, date) => dayIds.get(`${programOf(repKey, month)}:${date}`),
    programIds: [...programIds.values()],
    days: written.rows.length,
  };
}

async function insertLinks(tx, companyId, sql, links) {
  if (links.length === 0) return;
  await tx.query(sql, { companyId, rows: JSON.stringify(links) });
}

// Areas of a list of plan clients: each client's area, once, in order.
function areaIdsOf(plan, place, clientKeys) {
  return [...new Set(clientKeys.map((key) => place.areaOf(plan.clients[key])).filter(Boolean))];
}

async function insertDayLinks(tx, ctx, { plan, place, written }) {
  const areas = [];
  const clients = [];
  plan.tourPrograms.programs.forEach((p) => p.days.forEach((d) => {
    const dayId = written.dayOf(p.repKey, p.month, d.date);
    const userId = ctx.userIds.get(p.repKey);
    if (!dayId) return;
    areaIdsOf(plan, place, d.clientKeys).forEach((areaId) => areas.push({
      day_id: dayId, ref_id: areaId, sort_order: 0, user_id: userId,
    }));
    d.clientKeys.forEach((key, i) => clients.push({
      day_id: dayId, ref_id: ctx.clientIds[key], sort_order: i + 1, user_id: userId,
    }));
  }));
  const { id } = ctx.company;
  await insertLinks(tx, id, LINKS_SQL("tour_program_day_areas", "area_id"), areas);
  await insertLinks(
    tx,
    id,
    LINKS_SQL("tour_program_day_clients", "account_id", ", sort_order"),
    clients,
  );
}

// This month's planned visits are linked; next month's approved plans get their own visits
// and the rep's other planned visits of that month are cancelled (one plan only).
async function syncVisits(tx, ctx, plan, written) {
  const params = { companyId: ctx.company.id, timeZone: ctx.company.time_zone };
  const { programs } = plan.tourPrograms;
  const linkIds = programs.filter((p) => p.linkVisits)
    .map((p) => written.programOf(p.repKey, p.month)).filter(Boolean);
  const linked = linkIds.length === 0 ? { rowCount: 0 }
    : await tx.query(LINK_VISITS_SQL, { ...params, programIds: linkIds });
  const created = await inSequence(programs.filter((p) => p.createVisits), async (p) => {
    const actorId = ctx.userIds.get(p.reviewedByKey) ?? null;
    const values = {
      ...params, today: ctx.company.today, actorId, activityTypeId: ctx.typeId,
    };
    const ids = await tourActivities.insertForDays(tx, {
      ...values,
      dayIds: p.days.map((d) => written.dayOf(p.repKey, p.month, d.date)).filter(Boolean),
    });
    await tourActivities.cancelUnlinked(tx, {
      ...values, userId: ctx.userIds.get(p.repKey), planMonth: `${p.month}-01`,
    });
    return ids.length;
  });
  return { linked: linked.rowCount, created: created.reduce((sum, n) => sum + n, 0) };
}

// ctx: { company (with today), userIds, typeId, clientIds }; place: insertTerritory's.
// Returns { programs, days, linkedVisits, createdVisits, changeRequests }.
async function insertTourPrograms(tx, ctx, plan, place) {
  const tours = plan.tourPrograms;
  const none = {
    programs: 0, days: 0, linkedVisits: 0, createdVisits: 0, changeRequests: 0,
  };
  if (!tours || tours.programs.length === 0) return none;
  await tx.query(RULES_SQL, {
    companyId: ctx.company.id,
    minVisitsPerDay: tours.rules.minVisitsPerDay,
    userId: ctx.userIds.get("m0"),
  });
  const dayType = await fieldDayType(tx, ctx.company.id);
  const written = await insertPlans(tx, ctx, tours, dayType.id);
  if (written.programIds.length === 0) return none;
  await insertDayLinks(tx, ctx, { plan, place, written });
  const visits = await syncVisits(tx, ctx, plan, written);
  const changeRequests = await insertTourExtras(tx, ctx, {
    plan, place, written, dayType,
  });
  return {
    programs: written.programIds.length,
    days: written.days,
    linkedVisits: visits.linked,
    createdVisits: visits.created,
    changeRequests,
  };
}

module.exports = { insertTourPrograms, programRows, areaIdsOf };
