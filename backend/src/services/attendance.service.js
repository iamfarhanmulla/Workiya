const teamTodayRepository = require("../repositories/teamToday.repository");
const { dayContext } = require("./dayContext");
const { requireCompanyId } = require("./companyContext");
const { peopleScope, othersSql } = require("./dayAccess");
const {
  MARKS, markFor, monthColumns, totalsOf, countsFrom,
} = require("./attendanceMarks");

// Attendance sheets worked out from work days: a reviewer's team month and one's own month.

const MODULE = "ATTENDANCE";

function toFacts(row) {
  return {
    id: row.id,
    userId: row.user_id,
    workDate: row.work_date,
    status: row.status,
    countsAs: row.dt_counts_as,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    submittedAt: row.submitted_at,
    unlockedAt: row.unlocked_at,
    dayTypeName: row.dt_name,
  };
}

// data: monthData(). Dates before the company's first work day or the person's join date
// have no mark (they are not absences).
function marksOf(userId, data) {
  const byDate = new Map(data.days.filter((d) => d.user_id === userId)
    .map((d) => [d.work_date, toFacts(d)]));
  const { trackingStart, joinedOn } = data.starts;
  const ctx = {
    ...data.ctx, countsFrom: countsFrom(trackingStart, joinedOn.get(userId), data.ctx.today),
  };
  return data.columns.map((col) => markFor(col.date, byDate.get(col.date) || null, ctx));
}

async function monthData(companyId, userIds, month) {
  const ctx = await dayContext(companyId);
  const sheetMonth = month || ctx.today.slice(0, 7);
  const columns = monthColumns(sheetMonth, ctx);
  const [days, starts] = await Promise.all([
    teamTodayRepository.daysBetween(
      companyId,
      userIds,
      columns[0].date,
      columns[columns.length - 1].date,
    ),
    teamTodayRepository.countingStarts(companyId, userIds),
  ]);
  return {
    ctx, month: sheetMonth, columns, days, starts,
  };
}

const PRESENT_TODAY = new Set([MARKS.PRESENT, MARKS.HALF, MARKS.TODAY]);
const OFF_MARKS = new Set([MARKS.LEAVE, MARKS.HOLIDAY]);

function attendancePct(rows, workingDates) {
  let worked = 0;
  let expected = 0;
  rows.forEach((row) => row.marks.forEach((m) => {
    if (!workingDates.has(m.date) || m.mark === null || OFF_MARKS.has(m.mark)) return;
    expected += 1;
    if (m.mark === MARKS.PRESENT || m.mark === MARKS.TODAY) worked += 1;
    if (m.mark === MARKS.HALF) worked += 0.5;
  }));
  return expected === 0 ? null : Math.round((worked / expected) * 100);
}

// trackingStart: the company's first work day (null: none yet, so only today counts).
function kpisOf(rows, columns, today, trackingStart = null) {
  const todayMarks = rows.map((row) => row.marks.find((m) => m.date === today)).filter(Boolean);
  const todayColumn = columns.find((c) => c.today);
  const from = trackingStart || today;
  const workingDates = new Set(columns.filter((c) => !c.weekOff && !c.future && c.date >= from)
    .map((c) => c.date));
  const allMarks = rows.flatMap((row) => row.marks);
  return {
    presentToday: todayMarks.filter((m) => PRESENT_TODAY.has(m.mark)).length,
    teamSize: rows.length,
    onLeaveToday: todayMarks.filter((m) => m.mark === MARKS.LEAVE).length,
    notStartedToday: todayColumn && !todayColumn.weekOff
      ? todayMarks.filter((m) => m.dayId === null).length : 0,
    attendancePct: attendancePct(rows, workingDates),
    workingDaysSoFar: workingDates.size,
    lateStarts: allMarks.filter((m) => m.late).length,
    latePeople: rows.filter((row) => row.marks.some((m) => m.late)).length,
    daysNoReport: allMarks.filter((m) => m.mark === MARKS.ABSENT
      && (m.dayId === null || !["SUBMITTED", "APPROVED", "SENT_BACK"].includes(m.status)))
      .length,
  };
}

// GET /attendance: query { month?, branchId?, companyId? }.
async function teamMonth(user, query) {
  const companyId = requireCompanyId(user, query.companyId);
  const params = {};
  const scopeSql = othersSql(peopleScope(user, companyId, MODULE), "u.id", params);
  const people = await teamTodayRepository.people(params, {
    companyId, branchId: query.branchId, scopeSql,
  });
  const data = await monthData(companyId, people.map((p) => p.user_id), query.month);
  const rows = people.map((person) => {
    const marks = marksOf(person.user_id, data);
    return { user: person.user_json, marks, totals: totalsOf(marks) };
  });
  return {
    month: data.month,
    dates: data.columns,
    rows,
    kpis: kpisOf(rows, data.columns, data.ctx.today, data.starts.trackingStart),
  };
}

// GET /attendance/mine: query { month? }.
async function myMonth(user, query) {
  const companyId = requireCompanyId(user);
  const data = await monthData(companyId, [user.id], query.month);
  const marks = marksOf(user.id, data);
  return {
    month: data.month, dates: data.columns, marks, totals: totalsOf(marks),
  };
}

module.exports = {
  teamMonth, myMonth, kpisOf, attendancePct,
};
