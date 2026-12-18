// Writes what hangs off the demo monthly plans (scripts/demo/tourPrograms.js): reviewers'
// comments, the PENDING change requests and every plan's events. Times are the plan's local
// day and minutes in the company's time zone, never after now.

// SQL for a local day + minutes as timestamptz (NULL when the day is NULL). Needs @timeZone.
const localAt = (day, minutes) => `CASE WHEN ${day} IS NOT NULL THEN LEAST(now(),
  (${day} + make_interval(mins => ${minutes})) AT TIME ZONE @timeZone) END`;

const COMMENTS_SQL = `
  INSERT INTO tour_program_comments
    (company_id, tour_program_id, work_date, body, created_at, created_by, updated_by)
  SELECT @companyId, r.program_id, r.day, r.body, ${localAt("r.at_day", "r.at_min")}, r.by_id,
    r.by_id
  FROM jsonb_to_recordset(@rows::jsonb) AS r (program_id int, day date, body text,
    at_day date, at_min int, by_id int)`;

const CHANGES_SQL = `
  INSERT INTO tour_program_change_requests
    (company_id, tour_program_id, work_date, status, reason_code, note, day_type_id, area_ids,
     account_ids, before_snapshot, created_at, created_by, updated_by)
  SELECT @companyId, r.program_id, r.day, 'PENDING', r.reason_code, r.note, @dayTypeId,
    r.area_ids, r.account_ids, r.before, ${localAt("r.at_day", "r.at_min")}, r.by_id, r.by_id
  FROM jsonb_to_recordset(@rows::jsonb) AS r (program_id int, day date, reason_code text,
    note text, area_ids int[], account_ids int[], before jsonb, at_day date, at_min int,
    by_id int)`;

const EVENTS_SQL = `
  INSERT INTO tour_program_events
    (company_id, user_id, plan_month, tour_program_id, event, work_date, note, created_by,
     created_at)
  SELECT @companyId, r.user_id, r.plan_month, r.program_id, r.event, r.day, r.note, r.by_id,
    ${localAt("r.at_day", "r.at_min")}
  FROM jsonb_to_recordset(@rows::jsonb) AS r (user_id int, plan_month date, program_id int,
    event text, day date, note text, by_id int, at_day date, at_min int)`;

async function insertRows(tx, sql, params, rows) {
  if (rows.length === 0) return;
  await tx.query(sql, { ...params, rows: JSON.stringify(rows) });
}

const atParts = (time) => ({ at_day: time.date, at_min: time.minutes });

function commentRows(ctx, { plan, written }) {
  return plan.tourPrograms.programs.flatMap((p) => p.comments.map((c) => ({
    program_id: written.programOf(p.repKey, p.month),
    day: c.date,
    body: c.body,
    by_id: ctx.userIds.get(c.byKey),
    ...atParts(c.at),
  })));
}

function eventRows(ctx, { plan, written }) {
  const { programs, changeRequests } = plan.tourPrograms;
  const events = programs.flatMap((p) => p.events.map((e) => ({ p, e })))
    .concat(changeRequests.map((cr) => ({
      p: cr,
      e: {
        event: "CHANGE_REQUESTED", at: cr.at, byKey: cr.repKey, date: cr.date,
      },
    })));
  return events.map(({ p, e }) => ({
    user_id: ctx.userIds.get(p.repKey),
    plan_month: `${p.month}-01`,
    program_id: written.programOf(p.repKey, p.month),
    event: e.event,
    day: e.date ?? null,
    note: e.note ?? null,
    by_id: ctx.userIds.get(e.byKey) ?? null,
    ...atParts(e.at),
  }));
}

async function areaNames(tx, companyId, ids) {
  if (ids.length === 0) return new Map();
  const { rows } = await tx.query(`
    SELECT id, name FROM areas WHERE company_id = @companyId AND id = ANY(@ids::int[])`, {
    companyId, ids,
  });
  return new Map(rows.map((r) => [r.id, r.name]));
}

// The approved day at request time goes in before_snapshot: { dayTypeId, name, areas (names),
// accountIds }.
async function changeRows(tx, ctx, { plan, place, dayType }) {
  const { changeRequests } = plan.tourPrograms;
  const areasOf = (keys) => [...new Set(keys.map((k) => place.areaOf(plan.clients[k]))
    .filter(Boolean))];
  const names = await areaNames(tx, ctx.company.id, [...new Set(changeRequests
    .flatMap((cr) => areasOf(cr.beforeKeys.concat(cr.clientKeys))))]);
  return changeRequests.map((cr) => ({
    program_id: cr.programId,
    day: cr.date,
    reason_code: cr.reasonCode,
    note: cr.note,
    area_ids: areasOf(cr.clientKeys),
    account_ids: cr.clientKeys.map((k) => ctx.clientIds[k]),
    before: {
      dayTypeId: dayType.id,
      name: dayType.name,
      areas: areasOf(cr.beforeKeys).map((id) => names.get(id)).filter(Boolean),
      accountIds: cr.beforeKeys.map((k) => ctx.clientIds[k]),
    },
    by_id: ctx.userIds.get(cr.repKey),
    ...atParts(cr.at),
  }));
}

// parts: { plan, place, written (insertTourPrograms' ids), dayType: { id, name } }.
// Returns the number of change requests written.
async function insertTourExtras(tx, ctx, parts) {
  const params = { companyId: ctx.company.id, timeZone: ctx.company.time_zone };
  const requests = parts.plan.tourPrograms.changeRequests
    .map((cr) => ({ ...cr, programId: parts.written.programOf(cr.repKey, cr.month) }))
    .filter((cr) => cr.programId);
  const tourPrograms = { ...parts.plan.tourPrograms, changeRequests: requests };
  const withIds = { ...parts, plan: { ...parts.plan, tourPrograms } };
  await insertRows(tx, COMMENTS_SQL, params, commentRows(ctx, withIds));
  const changes = await changeRows(tx, ctx, withIds);
  await insertRows(tx, CHANGES_SQL, { ...params, dayTypeId: parts.dayType.id }, changes);
  await insertRows(tx, EVENTS_SQL, params, eventRows(ctx, withIds));
  return changes.length;
}

module.exports = {
  insertTourExtras, localAt, commentRows, eventRows,
};
