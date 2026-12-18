// Builds the API's TourProgram from loaded rows (pure). See tourProgramLoad for the loading.
const { toIso } = require("./dto/activity.dto");
const { toDayTypeOfRow, toComment } = require("./dto/tourProgram.dto");
const {
  monthDates, deadlineOf, daysBetween, monthState, firstOf,
} = require("./tourCalendar");
const { coverageOf, toPlanClient } = require("./tourCoverage");
const { warningsOf } = require("./tourWarnings");
const { TOUR_STATUSES: S, CHANGE_MODES, EDITABLE_STATUSES } = require("../constants/tourRules");

function plannedDatesOf(dayRows) {
  const map = new Map();
  dayRows.forEach((d) => (d.account_ids || []).forEach((id) => {
    map.set(id, [...(map.get(id) || []), d.work_date]);
  }));
  return map;
}

function groupBy(rows, key) {
  const map = new Map();
  rows.forEach((row) => map.set(row[key], [...(map.get(row[key]) || []), row]));
  return map;
}

// The facts per date the warnings and totals use.
function factsOf(dates, dayByDate) {
  return dates.map((d) => {
    const row = dayByDate.get(d.date);
    return {
      ...d,
      row,
      planned: Boolean(row),
      fieldDay: Boolean(row && row.dt_visits_expected),
      holiday: Boolean(row && row.dt_counts_as === "HOLIDAY"),
      clients: row ? row.account_ids || [] : [],
      areas: row ? row.areas || [] : [],
    };
  });
}

function totalsOf(facts, warningCount, lastMonthVisits) {
  const working = facts.filter((f) => !f.weekOff && !f.holiday);
  return {
    workingDays: working.length,
    plannedDays: working.filter((f) => f.planned).length,
    fieldDays: working.filter((f) => f.fieldDay).length,
    plannedVisits: facts.reduce((sum, f) => sum + f.clients.length, 0),
    holidays: facts.filter((f) => f.holiday && !f.weekOff).length,
    weekOffs: facts.filter((f) => f.weekOff).length,
    warningCount,
    lastMonthVisits: lastMonthVisits ?? null,
  };
}

function planClientOf(clientById, id) {
  const c = clientById.get(id);
  return c ? toPlanClient(c) : {
    id, name: "Unknown", typeName: null, category: null, areaId: null, areaName: null,
  };
}

function toPlanDay(f, extra) {
  const { row } = f;
  const clients = f.clients.map((id) => planClientOf(extra.clientById, id));
  const change = extra.pending.get(f.date);
  return {
    date: f.date,
    dow: f.dow,
    weekOff: f.weekOff,
    past: f.past,
    today: f.today,
    planned: f.planned,
    dayType: row ? toDayTypeOfRow(row) : null,
    areas: f.areas,
    clients,
    visits: clients.length,
    joint: row ? row.joint_json ?? null : null,
    note: row ? row.note ?? null : null,
    warnings: extra.warnings.get(f.date) || [],
    comments: (extra.comments.get(f.date) || []).map((c) => toComment(c, extra.viewerId)),
    changeRequest: change ? { id: change.id, status: change.status } : null,
    done: row && f.past && extra.approved ? row.done : null,
    teamJoint: (extra.teamJoint.get(f.date) || []).map((t) => t.person),
  };
}

// viewer: { id, isOwner, mayReview }.
function capabilitiesOf(status, open, plannedDays, viewer, rules) {
  const own = viewer.isOwner && open;
  const approved = status === S.APPROVED;
  const editable = status === S.NOT_STARTED || EDITABLE_STATUSES.includes(status);
  const freely = approved && rules.changeMode === CHANGE_MODES.FREELY;
  return {
    canEdit: own && (editable || freely),
    canSend: own && EDITABLE_STATUSES.includes(status) && plannedDays > 0,
    canWithdraw: false,
    canReview: Boolean(viewer.mayReview) && status === S.SUBMITTED,
    canRequestChange: own && approved && rules.changeMode === CHANGE_MODES.WITH_APPROVAL,
    canEditApprovedFreely: own && freely,
  };
}

function reviewFields(program) {
  return {
    submittedAt: toIso(program && program.submitted_at),
    reviewOpenedAt: toIso(program && program.review_opened_at),
    reviewedBy: (program && program.reviewer_json) ?? null,
    reviewedAt: toIso(program && program.reviewed_at),
    reviewNote: (program && program.review_note) ?? null,
  };
}

function headerOf(b, status) {
  const deadline = deadlineOf(b.month, b.ctx.rules.sendByDay);
  const { program } = b;
  return {
    id: program ? program.id : null,
    month: b.month,
    status,
    user: b.person.person,
    reviewer: b.person.manager_json ?? null,
    deadline,
    daysLeft: daysBetween(b.ctx.today, deadline),
    sentLate: Boolean(program && program.submitted_date && program.submitted_date > deadline),
    ...reviewFields(program),
  };
}

// b: { ctx, month, person, program, days, clients, centres, comments, pending, teamJoint,
//      lastMonthVisits, viewer }. clients are toClient() objects.
function buildProgram(b) {
  const status = b.program ? b.program.status : S.NOT_STARTED;
  const dates = monthDates(b.month, { today: b.ctx.today, weekOff: b.ctx.weekOff });
  const facts = factsOf(dates, new Map(b.days.map((d) => [d.work_date, d])));
  const plannedDates = plannedDatesOf(b.days);
  const coverage = coverageOf(b.clients, plannedDates);
  const warnings = warningsOf({
    days: facts.filter((f) => !f.holiday),
    centres: b.centres,
    rules: b.ctx.rules,
    today: b.ctx.today,
    coverage,
    clients: b.clients,
    plannedDates,
  });
  const totals = totalsOf(facts, warnings.all.length, b.lastMonthVisits);
  const extra = {
    clientById: new Map(b.clients.map((c) => [c.id, c])),
    pending: new Map((b.pending || []).map((p) => [p.work_date, p])),
    comments: groupBy(b.comments || [], "work_date"),
    teamJoint: groupBy(b.teamJoint || [], "work_date"),
    warnings: warnings.byDate,
    viewerId: b.viewer.id,
    approved: status === S.APPROVED,
  };
  const open = monthState(b.month, b.ctx.today) === "OPEN";
  const caps = capabilitiesOf(status, open, totals.plannedDays, b.viewer, b.ctx.rules);
  caps.canWithdraw = Boolean(b.viewer.isOwner && status === S.SUBMITTED
    && !b.program.review_opened_at);
  return {
    ...headerOf(b, status),
    totals,
    coverage,
    warnings: warnings.all,
    days: facts.map((f) => toPlanDay(f, extra)),
    ...caps,
  };
}

module.exports = {
  buildProgram, plannedDatesOf, groupBy, firstOfMonth: firstOf,
};
