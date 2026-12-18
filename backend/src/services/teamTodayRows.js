// Pure helpers of "Team today": each person's status on the date, their last activity, the
// needs-attention order and the KPI tiles.
const { toPlace } = require("./dto/workDay.dto");
const { toIso } = require("./dto/activity.dto");
const { isLate } = require("./dayStatus");
const { COUNTS_AS, SENT_STATUSES } = require("../constants/dayRules");

const ORDER = Object.freeze({ NOT_STARTED: 0, STARTED_NO_VISITS: 1 });

function statusOf(row) {
  if (!row.day_id) return "NOT_STARTED";
  if (row.dt_counts_as === COUNTS_AS.LEAVE) return "LEAVE";
  if (row.dt_counts_as === COUNTS_AS.HOLIDAY) return "HOLIDAY";
  if (SENT_STATUSES.includes(row.status)) return "REPORT_SENT";
  if (row.ended_at) return "DAY_ENDED";
  if (!row.dt_visits_expected) return "NON_FIELD";
  return row.visits_done > 0 ? "ON_FIELD" : "STARTED_NO_VISITS";
}

// The latest of: the last visit, ending the day, starting the day.
function lastActivityOf(row) {
  const events = [];
  if (row.last_at) {
    events.push({
      at: row.last_at,
      text: row.last_client ? `Visit: ${row.last_client}` : "Visit reported",
      place: toPlace(row.last_latitude, row.last_longitude, null, null),
    });
  }
  if (row.ended_at) {
    const text = row.auto_closed ? "Day closed" : "Ended the day";
    events.push({ at: row.ended_at, text, place: null });
  }
  if (row.started_at) {
    events.push({
      at: row.started_at,
      text: "Started the day",
      place: toPlace(
        row.start_latitude,
        row.start_longitude,
        row.start_accuracy_m,
        row.start_address,
      ),
    });
  }
  if (events.length === 0) return null;
  const latest = events.reduce((a, b) => (new Date(b.at) > new Date(a.at) ? b : a));
  return { ...latest, at: toIso(latest.at) };
}

// Whether the client of the last visit is in an area of the APPROVED plan of the date:
// 'IN_PLAN' | 'AWAY', or null without a plan with areas, a visit, or the client's area.
function planMatchOf(row, planDay) {
  const areas = planDay?.area_names || [];
  if (areas.length === 0 || !row.last_at || !row.last_area) return null;
  return areas.includes(row.last_area) ? "IN_PLAN" : "AWAY";
}

// planDay: the person's APPROVED plan day of the date (tourProgramPlan.approvedDaysFor row)
// or null.
function toRow(row, ctx, planDay = null) {
  const facts = { countsAs: row.dt_counts_as, startedAt: row.started_at };
  return {
    user: row.user_json,
    status: statusOf(row),
    dayType: row.dt_name ?? null,
    startedAt: toIso(row.started_at),
    start: toPlace(
      row.start_latitude,
      row.start_longitude,
      row.start_accuracy_m,
      row.start_address,
    ),
    late: row.day_id ? isLate(facts, ctx.rules, ctx.timeZone) : false,
    visitsDone: row.visits_done,
    planned: row.planned,
    lastActivity: lastActivityOf(row),
    companions: row.companion_names || [],
    dayId: row.day_id ?? null,
    plannedAreas: planDay ? planDay.area_names || [] : [],
    plannedClients: planDay ? planDay.client_count ?? 0 : null,
    planMatch: planMatchOf(row, planDay),
  };
}

// Needs attention first (not started, started without visits), then everyone else; the
// name order from the query is kept inside each group.
function sortRows(rows) {
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => ((ORDER[a.row.status] ?? 2) - (ORDER[b.row.status] ?? 2))
      || a.index - b.index)
    .map(({ row }) => row);
}

const LEAVE_LIKE = new Set(["LEAVE", "HOLIDAY"]);

function kpisOf(rows) {
  const count = (test) => rows.filter(test).length;
  const started = rows.filter((r) => r.dayId && !LEAVE_LIKE.has(r.status));
  return {
    team: rows.length,
    started: started.length,
    onTime: started.filter((r) => !r.late).length,
    late: started.filter((r) => r.late).length,
    notStarted: count((r) => r.status === "NOT_STARTED"),
    onLeave: count((r) => r.status === "LEAVE"),
    visitsDone: rows.reduce((sum, r) => sum + r.visitsDone, 0),
    planned: rows.reduce((sum, r) => sum + r.planned, 0),
    jointWorking: rows.filter((r) => r.companions.length > 0)
      .map((r) => `${r.user.name} with ${r.companions.join(", ")}`),
    reportsSent: count((r) => r.status === "REPORT_SENT"),
    onField: count((r) => r.status === "ON_FIELD"),
    awayFromPlan: count((r) => r.planMatch === "AWAY"),
  };
}

module.exports = {
  statusOf, lastActivityOf, toRow, sortRows, kpisOf, planMatchOf,
};
