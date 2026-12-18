const db = require("../config/db");
const { personJson } = require("./workDaySql");

// What hangs off a monthly plan: reviewer comments on dates, the event history (append-only),
// waiting change requests per date and joint working named on other people's plans.

async function commentsFor(companyId, programIds) {
  if (programIds.length === 0) return [];
  const { rows } = await db.query(`
    SELECT cm.id, cm.tour_program_id, to_char(cm.work_date, 'YYYY-MM-DD') AS work_date,
      cm.body, cm.created_by, cm.created_at, ${personJson("cm.created_by")} AS by_json
    FROM tour_program_comments cm
    WHERE cm.company_id = @companyId AND cm.tour_program_id = ANY(@programIds::int[])
      AND NOT cm.is_deleted
    ORDER BY cm.work_date, cm.created_at, cm.id`, { companyId, programIds });
  return rows;
}

async function findComment(companyId, id) {
  const { rows } = await db.query(`
    SELECT id, tour_program_id, to_char(work_date, 'YYYY-MM-DD') AS work_date, body, created_by
    FROM tour_program_comments
    WHERE company_id = @companyId AND id = @id AND NOT is_deleted`, { companyId, id });
  return rows[0] || null;
}

async function insertComment(tx, {
  companyId, programId, date, body, userId,
}) {
  const { rows } = await tx.query(`
    INSERT INTO tour_program_comments (company_id, tour_program_id, work_date, body, created_by,
      updated_by)
    VALUES (@companyId, @programId, @date::date, @body, @userId, @userId)
    RETURNING id`, {
    companyId, programId, date, body, userId,
  });
  return rows[0].id;
}

async function deleteComment(companyId, id, userId) {
  const { rowCount } = await db.query(`
    UPDATE tour_program_comments SET is_deleted = true, updated_at = now(), updated_by = @userId
    WHERE company_id = @companyId AND id = @id AND NOT is_deleted`, { companyId, id, userId });
  return rowCount > 0;
}

// event: { companyId, userId, planMonth: 'YYYY-MM-01', programId, event, date, note, by }.
async function insertEvent(q, event) {
  await q.query(`
    INSERT INTO tour_program_events (company_id, user_id, plan_month, tour_program_id, event,
      work_date, note, created_by)
    VALUES (@companyId, @userId, @planMonth::date, @programId, @event, @date::date, @note, @by)`, {
    companyId: event.companyId,
    userId: event.userId,
    planMonth: event.planMonth,
    programId: event.programId ?? null,
    event: event.event,
    date: event.date ?? null,
    note: event.note ? String(event.note).slice(0, 500) : null,
    by: event.by ?? null,
  });
}

// Events of one person's month, newest first.
async function eventsFor(companyId, userId, planMonth) {
  const { rows } = await db.query(`
    SELECT e.id, e.event, e.created_at, to_char(e.work_date, 'YYYY-MM-DD') AS work_date, e.note,
      ${personJson("e.created_by")} AS by_json
    FROM tour_program_events e
    WHERE e.company_id = @companyId AND e.user_id = @userId AND e.plan_month = @planMonth::date
    ORDER BY e.created_at DESC, e.id DESC`, { companyId, userId, planMonth });
  return rows;
}

// People already reminded about the month today (company local date).
async function remindedToday(companyId, userIds, planMonth) {
  if (userIds.length === 0) return [];
  const { rows } = await db.query(`
    SELECT DISTINCT e.user_id
    FROM tour_program_events e JOIN companies c ON c.id = e.company_id
    WHERE e.company_id = @companyId AND e.user_id = ANY(@userIds::int[])
      AND e.plan_month = @planMonth::date AND e.event = 'REMINDED'
      AND (e.created_at AT TIME ZONE c.time_zone)::date
        = (now() AT TIME ZONE c.time_zone)::date`, { companyId, userIds, planMonth });
  return rows.map((row) => row.user_id);
}

// The waiting change request of each date, per program.
async function pendingChangesFor(companyId, programIds) {
  if (programIds.length === 0) return [];
  const { rows } = await db.query(`
    SELECT id, tour_program_id, to_char(work_date, 'YYYY-MM-DD') AS work_date, status
    FROM tour_program_change_requests
    WHERE company_id = @companyId AND tour_program_id = ANY(@programIds::int[])
      AND status = 'PENDING' AND NOT is_deleted`, { companyId, programIds });
  return rows;
}

// People of the manager's team whose plan (any status) names the manager for joint working.
// -> [{ work_date, person }]
async function teamJointFor(companyId, planMonth, managerId) {
  const { rows } = await db.query(`
    SELECT to_char(d.work_date, 'YYYY-MM-DD') AS work_date, ${personJson("tp.user_id")} AS person
    FROM tour_program_days d
    JOIN tour_programs tp ON tp.id = d.tour_program_id AND NOT tp.is_deleted
    WHERE d.company_id = @companyId AND d.joint_user_id = @managerId AND NOT d.is_deleted
      AND tp.plan_month = @planMonth::date
      AND tp.user_id IN (SELECT user_id FROM user_team(@companyId::int, @managerId::int))
    ORDER BY d.work_date, tp.user_id`, { companyId, planMonth, managerId });
  return rows;
}

module.exports = {
  commentsFor,
  findComment,
  insertComment,
  deleteComment,
  insertEvent,
  eventsFor,
  remindedToday,
  pendingChangesFor,
  teamJointFor,
};
