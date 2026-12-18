const db = require("../config/db");
const { personJson } = require("./workDaySql");

// Change requests on approved monthly plan days (tour_program_change_requests).

const REQUEST_COLUMNS = `cr.id, cr.company_id, cr.tour_program_id, tp.user_id,
  to_char(tp.plan_month, 'YYYY-MM') AS month, to_char(cr.work_date, 'YYYY-MM-DD') AS work_date,
  cr.status, cr.reason_code, cr.note, cr.day_type_id, cr.area_ids, cr.account_ids,
  cr.joint_user_id, cr.day_note, to_char(cr.move_removed_to, 'YYYY-MM-DD') AS move_removed_to,
  cr.before_snapshot, cr.created_at, cr.decided_by, cr.decided_at, cr.decision_note,
  ${personJson("tp.user_id")} AS user_json, ${personJson("cr.decided_by")} AS decided_json,
  dt.name AS after_day_type, dt.visits_expected AS after_visits_expected,
  COALESCE((SELECT array_agg(ar.name ORDER BY ar.name) FROM areas ar
    WHERE ar.company_id = cr.company_id AND ar.id = ANY(cr.area_ids)), '{}') AS after_area_names`;

const REQUEST_FROM = `FROM tour_program_change_requests cr
  JOIN tour_programs tp ON tp.id = cr.tour_program_id AND tp.company_id = cr.company_id
  JOIN day_types dt ON dt.id = cr.day_type_id`;

async function findById(companyId, id, q = db) {
  const { rows } = await q.query(`SELECT ${REQUEST_COLUMNS} ${REQUEST_FROM}
    WHERE cr.company_id = @companyId AND cr.id = @id AND NOT cr.is_deleted`, { companyId, id });
  return rows[0] || null;
}

// filter: { programId } or { userIds, planMonth?, status? }. Newest first.
async function list(companyId, filter) {
  const params = { companyId };
  const where = ["cr.company_id = @companyId", "NOT cr.is_deleted", "NOT tp.is_deleted"];
  if (filter.programId) {
    params.programId = filter.programId;
    where.push("cr.tour_program_id = @programId");
  }
  if (filter.userIds) {
    params.userIds = filter.userIds;
    where.push("tp.user_id = ANY(@userIds::int[])");
  }
  if (filter.planMonth) {
    params.planMonth = filter.planMonth;
    where.push("tp.plan_month = @planMonth::date");
  }
  if (filter.status) {
    params.status = filter.status;
    where.push("cr.status = @status");
  }
  const { rows } = await db.query(`SELECT ${REQUEST_COLUMNS} ${REQUEST_FROM}
    WHERE ${where.join(" AND ")}
    ORDER BY cr.created_at DESC, cr.id DESC`, params);
  return rows;
}

// values: { companyId, programId, date, reasonCode, note, dayTypeId, areaIds, accountIds,
// jointUserId, dayNote, moveRemovedTo, before, userId }. Throws a unique violation when a
// request for the date is already waiting.
async function insert(tx, v) {
  const { rows } = await tx.query(`
    INSERT INTO tour_program_change_requests (company_id, tour_program_id, work_date,
      reason_code, note, day_type_id, area_ids, account_ids, joint_user_id, day_note,
      move_removed_to, before_snapshot, created_by, updated_by)
    VALUES (@companyId, @programId, @date::date, @reasonCode, @note, @dayTypeId,
      @areaIds::int[], @accountIds::int[], @jointUserId, @dayNote, @moveRemovedTo::date,
      @before::jsonb, @userId, @userId)
    RETURNING id`, {
    companyId: v.companyId,
    programId: v.programId,
    date: v.date,
    reasonCode: v.reasonCode,
    note: v.note ?? null,
    dayTypeId: v.dayTypeId,
    areaIds: v.areaIds,
    accountIds: v.accountIds,
    jointUserId: v.jointUserId ?? null,
    dayNote: v.dayNote ?? null,
    moveRemovedTo: v.moveRemovedTo ?? null,
    before: v.before ? JSON.stringify(v.before) : null,
    userId: v.userId,
  });
  return rows[0].id;
}

// Locks a request and returns its status; null when missing.
async function lock(tx, companyId, id) {
  const { rows } = await tx.query(`
    SELECT id, status FROM tour_program_change_requests
    WHERE company_id = @companyId AND id = @id AND NOT is_deleted
    FOR UPDATE`, { companyId, id });
  return rows[0] || null;
}

// status: APPROVED | DECLINED | CANCELLED.
async function decide(tx, {
  companyId, id, status, note, userId, byReviewer,
}) {
  await tx.query(`
    UPDATE tour_program_change_requests SET status = @status,
      decided_by = CASE WHEN @byReviewer::boolean THEN @userId::int END,
      decided_at = CASE WHEN @byReviewer::boolean THEN now() END,
      decision_note = @note, updated_at = now(), updated_by = @userId
    WHERE company_id = @companyId AND id = @id AND NOT is_deleted`, {
    companyId, id, status, note: note ?? null, userId, byReviewer: Boolean(byReviewer),
  });
}

module.exports = {
  findById, list, insert, lock, decide,
};
