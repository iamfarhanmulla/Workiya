const { ensureDefaults } = require("../../src/repositories/dayRules.repository");

// Writes the demo daily reports (scripts/demo/workDays.js) with their companions and areas.
// Times are the plan's local minutes in the company's time zone, never after now.

const at = (minutes) => `CASE WHEN ${minutes} IS NOT NULL THEN LEAST(now(),
  (r.day + make_interval(mins => ${minutes})) AT TIME ZONE @timeZone) END`;

const DAYS_SQL = `
  INSERT INTO work_days
    (company_id, user_id, work_date, day_type_id, status, started_at, start_latitude,
     start_longitude, ended_at, end_latitude, end_longitude, auto_closed, km_auto, km_reported,
     stay, leave_reason, submitted_at, reviewed_by, reviewed_at, review_note, created_by,
     updated_by)
  SELECT @companyId, r.user_id, r.day, r.day_type_id, r.status, ${at("r.start_min")},
    r.start_lat, r.start_lng, ${at("r.end_min")}, r.end_lat, r.end_lng, r.auto_closed,
    r.km_auto, r.km_reported, r.stay, r.leave_reason, ${at("r.sent_min")},
    r.reviewer, ${at("r.sent_min + r.review_min")}, r.review_note, r.user_id, r.user_id
  FROM jsonb_to_recordset(@rows::jsonb) AS r (user_id int, day date, day_type_id int,
    status text, start_min int, start_lat numeric, start_lng numeric, end_min int,
    end_lat numeric, end_lng numeric, auto_closed boolean, km_auto numeric,
    km_reported numeric, stay text, leave_reason text, sent_min int, reviewer int,
    review_min int, review_note text)
  RETURNING id, user_id, to_char(work_date, 'YYYY-MM-DD') AS work_date`;

const LINKS_SQL = (table, column) => `
  INSERT INTO ${table} (company_id, work_day_id, ${column}, created_by, updated_by)
  SELECT @companyId, r.day_id, r.ref_id, r.user_id, r.user_id
  FROM jsonb_to_recordset(@rows::jsonb) AS r (day_id int, ref_id int, user_id int)`;

async function dayTypeIds(tx, companyId) {
  await ensureDefaults(companyId, tx);
  const { rows } = await tx.query(`
    SELECT id, code FROM day_types
    WHERE company_id = @companyId AND code IN ('FIELD', 'LEAVE') AND NOT is_deleted`, {
    companyId,
  });
  return Object.fromEntries(rows.map((row) => [row.code, row.id]));
}

function dayRows(ctx, plan, typeIds) {
  const repByKey = new Map(plan.reps.map((rep) => [rep.key, rep]));
  return plan.workDays.map((d) => {
    const reviewed = d.reviewMinutes !== null || d.status === "SENT_BACK";
    const reviewer = reviewed ? ctx.userIds.get(repByKey.get(d.repKey).managerKey) ?? null : null;
    return {
      user_id: ctx.userIds.get(d.repKey),
      day: d.date,
      day_type_id: typeIds[d.type],
      status: d.status,
      start_min: d.startMinutes,
      start_lat: d.start ? d.start.latitude : null,
      start_lng: d.start ? d.start.longitude : null,
      end_min: d.endMinutes,
      end_lat: d.end ? d.end.latitude : null,
      end_lng: d.end ? d.end.longitude : null,
      auto_closed: d.autoClosed,
      km_auto: d.kmAuto,
      km_reported: d.kmReported,
      stay: d.type === "FIELD" ? "HQ" : null,
      leave_reason: d.leaveReason,
      sent_min: d.sentMinutes,
      reviewer,
      review_min: reviewer ? (d.reviewMinutes ?? 240) : null,
      review_note: d.reviewNote,
    };
  });
}

// links: [{ day_id, ref_id, user_id }].
async function insertLinks(tx, companyId, table, column, links) {
  if (links.length === 0) return;
  await tx.query(LINKS_SQL(table, column), { companyId, rows: JSON.stringify(links) });
}

// ctx: { company, userIds }; place: insertTerritory's { areaOf }. Returns the days written.
async function insertWorkDays(tx, ctx, plan, place) {
  if (plan.workDays.length === 0) return 0;
  const typeIds = await dayTypeIds(tx, ctx.company.id);
  const { rows } = await tx.query(DAYS_SQL, {
    companyId: ctx.company.id,
    timeZone: ctx.company.time_zone,
    rows: JSON.stringify(dayRows(ctx, plan, typeIds)),
  });
  const idOf = new Map(rows.map((row) => [`${row.user_id}:${row.work_date}`, row.id]));
  const repByKey = new Map(plan.reps.map((rep) => [rep.key, rep]));
  const link = (d, refId) => ({
    day_id: idOf.get(`${ctx.userIds.get(d.repKey)}:${d.date}`),
    ref_id: refId,
    user_id: ctx.userIds.get(d.repKey),
  });
  const companions = plan.workDays.filter((d) => d.companionKey)
    .map((d) => link(d, ctx.userIds.get(d.companionKey)));
  const areas = plan.workDays.filter((d) => d.type === "FIELD")
    .map((d) => link(d, place.areaOf(repByKey.get(d.repKey))))
    .filter((l) => l.ref_id);
  await insertLinks(tx, ctx.company.id, "work_day_companions", "user_id", companions);
  await insertLinks(tx, ctx.company.id, "work_day_areas", "area_id", areas);
  return rows.length;
}

module.exports = { insertWorkDays, dayRows };
