const { reserveIds, REJECT_COMMENT } = require("./insertWork");

// Writes the demo visits (activities, tagged PLAN with their month like "Generate plan"; the
// few unplanned extra visits are MANUAL) and the reports of the visits that were done. Times
// are the plan's local day and slot in the company's time zone; nothing is ever dated after
// now.

const VISITS_SQL = `
  INSERT INTO activities
    (id, company_id, activity_type_id, account_id, assigned_to, assigned_by, title, status,
     priority, due_at, completed_at, source, plan_month, created_at, created_by, updated_by)
  SELECT r.id, @companyId, @typeId, r.account_id, r.assigned_to, r.assigned_by, r.title,
         r.status, 'Medium', (r.day + time '18:00') AT TIME ZONE @timeZone,
         CASE WHEN r.status = 'Completed' THEN LEAST(now(),
           (r.day + make_interval(mins => r.slot + r.minutes)) AT TIME ZONE @timeZone) END,
         CASE WHEN r.extra THEN 'MANUAL' ELSE 'PLAN' END,
         CASE WHEN r.extra THEN NULL ELSE r.plan_month END,
         LEAST(now(), CASE WHEN r.extra
           THEN (r.day + make_interval(mins => r.slot)) AT TIME ZONE @timeZone
           ELSE (r.plan_month + time '09:00') AT TIME ZONE @timeZone END),
         r.assigned_by, r.assigned_by
  FROM jsonb_to_recordset(@rows::jsonb) AS r (id int, account_id int, assigned_to int,
    assigned_by int, title text, status text, day date, slot int, minutes int, plan_month date,
    extra boolean)`;

const REPORTS_SQL = `
  INSERT INTO submissions
    (company_id, activity_id, submitted_by, check_in_at, check_in_latitude, check_in_longitude,
     check_out_at, check_out_latitude, check_out_longitude, notes, rating, answers,
     review_status, reviewed_by, reviewed_at, review_comment, submitted_at, created_at,
     created_by, updated_by)
  SELECT @companyId, r.activity_id, r.user_id, t.check_in, r.latitude, r.longitude,
         t.check_out, r.latitude, r.longitude, r.note, r.rating, '{}'::jsonb, r.review,
         CASE WHEN r.review <> 'Pending' THEN r.reviewer END,
         CASE WHEN r.review <> 'Pending'
           THEN LEAST(now(), t.check_out + r.review_hours * interval '1 hour') END,
         CASE WHEN r.review = 'Rejected' THEN @rejectComment END,
         t.check_out, t.check_out, r.user_id, r.user_id
  FROM jsonb_to_recordset(@rows::jsonb) AS r (activity_id int, user_id int, reviewer int,
    day date, slot int, minutes int, latitude numeric, longitude numeric, note text,
    rating smallint, review text, review_hours int)
  CROSS JOIN LATERAL (SELECT
    LEAST(now(), (r.day + make_interval(mins => r.slot)) AT TIME ZONE @timeZone) AS check_in,
    LEAST(now(), (r.day + make_interval(mins => r.slot + r.minutes)) AT TIME ZONE @timeZone)
      AS check_out) t`;

function visitRows(ctx, plan, clientIds, visitIds) {
  const repByKey = new Map(plan.reps.map((rep) => [rep.key, rep]));
  return plan.visits.map((v, i) => {
    const client = plan.clients[v.clientKey];
    return {
      id: visitIds[i],
      account_id: clientIds[v.clientKey],
      assigned_to: ctx.userIds.get(v.repKey),
      assigned_by: ctx.userIds.get(repByKey.get(v.repKey).managerKey),
      title: `Visit: ${client.name}`.slice(0, 300),
      status: v.status,
      day: v.date,
      slot: v.slot,
      minutes: v.minutes,
      plan_month: `${v.month}-01`,
      extra: Boolean(v.extra),
    };
  });
}

function reportRows(plan, visits) {
  return plan.visits.flatMap((v, i) => {
    if (!v.review) return [];
    const client = plan.clients[v.clientKey];
    return [{
      activity_id: visits[i].id,
      user_id: visits[i].assigned_to,
      reviewer: visits[i].assigned_by,
      day: v.date,
      slot: v.slot,
      minutes: v.minutes,
      latitude: client.latitude,
      longitude: client.longitude,
      note: v.note,
      rating: v.rating,
      review: v.review,
      review_hours: v.reviewHours,
    }];
  });
}

// ctx: { company, userIds, typeId }. Returns { visits, reports } written.
async function insertVisits(tx, ctx, plan, clientIds) {
  const visitIds = await reserveIds(tx, "activities", plan.visits.length);
  const visits = visitRows(ctx, plan, clientIds, visitIds);
  const params = { companyId: ctx.company.id, timeZone: ctx.company.time_zone };
  if (visits.length > 0) {
    await tx.query(VISITS_SQL, { ...params, typeId: ctx.typeId, rows: JSON.stringify(visits) });
  }
  const reports = reportRows(plan, visits);
  if (reports.length > 0) {
    await tx.query(REPORTS_SQL, {
      ...params, rejectComment: REJECT_COMMENT, rows: JSON.stringify(reports),
    });
  }
  return { visits: visits.length, reports: reports.length };
}

module.exports = { insertVisits, visitRows, reportRows };
