const db = require("../config/db");
const { DAY_FROM, DAY_STATS, DAY_COLUMNS } = require("./workDaySql");

// Work days (daily reports): one per person per local date. Reads return the full day row
// (DAY_COLUMNS); `stats` = { farMeters } from the company's rules.

const SELECT_DAY = `SELECT ${DAY_COLUMNS} ${DAY_FROM} ${DAY_STATS}`;

async function findById(companyId, id, stats, tx = db) {
  const { rows } = await tx.query(`${SELECT_DAY}
    WHERE w.id = @id AND w.company_id = @companyId AND NOT w.is_deleted`, {
    id, companyId, farMeters: stats.farMeters,
  });
  return rows[0] || null;
}

async function findByUserDate(companyId, userId, date, stats) {
  const { rows } = await db.query(`${SELECT_DAY}
    WHERE w.company_id = @companyId AND w.user_id = @userId AND w.work_date = @date::date
      AND NOT w.is_deleted`, {
    companyId, userId, date, farMeters: stats.farMeters,
  });
  return rows[0] || null;
}

// Days not sent yet before `today`, newest first.
async function findUnsentBefore(companyId, userId, today, stats) {
  const { rows } = await db.query(`${SELECT_DAY}
    WHERE w.company_id = @companyId AND w.user_id = @userId AND w.work_date < @today::date
      AND w.status IN ('IN_PROGRESS', 'AUTO_CLOSED') AND NOT w.is_deleted
    ORDER BY w.work_date DESC`, {
    companyId, userId, today, farMeters: stats.farMeters,
  });
  return rows;
}

const INSERT_DAY = `
  INSERT INTO work_days
    (company_id, user_id, work_date, day_type_id, travel_mode_id, status, started_at,
     start_latitude, start_longitude, start_accuracy_m, start_address, ended_at,
     meeting_note, leave_reason, note, submitted_at, created_by, updated_by)
  VALUES
    (@companyId, @userId, @workDate::date, @dayTypeId, @travelModeId, @status, now(),
     @latitude, @longitude, @accuracyM, @address,
     CASE WHEN @sendNow::boolean THEN now() END,
     @meetingNote, @leaveReason, @note, CASE WHEN @sendNow::boolean THEN now() END,
     @userId, @userId)
  RETURNING id`;

// values: { companyId, userId, workDate, dayTypeId, travelModeId, latitude, longitude,
// accuracyM, address, meetingNote, leaveReason, note, sendNow }. Leave and holiday days are
// ended and sent at once (sendNow). Throws a unique violation when the day exists.
async function insert(tx, values) {
  const { rows } = await tx.query(INSERT_DAY, {
    companyId: values.companyId,
    userId: values.userId,
    workDate: values.workDate,
    dayTypeId: values.dayTypeId,
    travelModeId: values.travelModeId ?? null,
    status: values.sendNow ? "SUBMITTED" : "IN_PROGRESS",
    latitude: values.latitude ?? null,
    longitude: values.longitude ?? null,
    accuracyM: values.accuracyM ?? null,
    address: values.address ?? null,
    meetingNote: values.meetingNote ?? null,
    leaveReason: values.leaveReason ?? null,
    note: values.note ?? null,
    sendNow: Boolean(values.sendNow),
  });
  return rows[0].id;
}

// Locks the day row for a change; returns the plain row (no joins) or null.
async function lockForUpdate(tx, companyId, id) {
  const { rows } = await tx.query(`
    SELECT w.id, w.company_id, w.user_id, to_char(w.work_date, 'YYYY-MM-DD') AS work_date,
      w.status, w.day_type_id, w.started_at, w.ended_at, w.submitted_at, w.unlocked_at,
      w.reviewed_at, w.km_auto, w.km_reported
    FROM work_days w
    WHERE w.id = @id AND w.company_id = @companyId AND NOT w.is_deleted
    FOR UPDATE`, { id, companyId });
  return rows[0] || null;
}

// Columns a change may set (camelCase field -> column). Only these are ever written.
const UPDATABLE = Object.freeze({
  status: "status",
  endedAt: "ended_at",
  endLatitude: "end_latitude",
  endLongitude: "end_longitude",
  endAccuracyM: "end_accuracy_m",
  endAddress: "end_address",
  kmAuto: "km_auto",
  kmReported: "km_reported",
  stay: "stay",
  highlight: "highlight",
  offPlanReason: "off_plan_reason",
  submittedAt: "submitted_at",
  reviewedBy: "reviewed_by",
  reviewedAt: "reviewed_at",
  reviewNote: "review_note",
  unlockedBy: "unlocked_by",
  unlockedAt: "unlocked_at",
});

// fields: subset of UPDATABLE keys; a value of "NOW" stores now().
async function update(tx, companyId, id, fields, userId) {
  const params = { companyId, id, userId };
  const sets = Object.entries(fields)
    .filter(([key]) => UPDATABLE[key])
    .map(([key, value]) => {
      if (value === "NOW") return `${UPDATABLE[key]} = now()`;
      params[`v_${key}`] = value;
      return `${UPDATABLE[key]} = @v_${key}`;
    });
  if (sets.length === 0) return 0;
  const { rowCount } = await tx.query(`
    UPDATE work_days SET ${sets.join(", ")}, updated_at = now(), updated_by = @userId
    WHERE id = @id AND company_id = @companyId AND NOT is_deleted`, params);
  return rowCount;
}

// Whether userId is below managerId in "Reports to" (any depth).
async function inTeam(companyId, managerId, userId) {
  const { rows } = await db.query(`
    SELECT EXISTS (SELECT 1 FROM user_team(@companyId::int, @managerId::int) t
      WHERE t.user_id = @userId) AS found`, { companyId, managerId, userId });
  return Boolean(rows[0] && rows[0].found);
}

module.exports = {
  findById,
  findByUserDate,
  findUnsentBefore,
  insert,
  lockForUpdate,
  update,
  inTeam,
  UPDATABLE,
};
