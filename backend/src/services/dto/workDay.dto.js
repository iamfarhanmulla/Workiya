const { toIso, toNumber } = require("./activity.dto");
const {
  isLate, isSentLate, workedMinutes, capabilities,
} = require("../dayStatus");
const { shownKm, kmEdited } = require("../dayKm");
const { flagsFor } = require("../dayFlags");
const { localMinutes } = require("../dayClock");

// Maps a work day row (repositories/workDaySql DAY_COLUMNS) to the API's WorkDay.

// The facts the pure day rules need (services/dayStatus).
function dayFacts(row) {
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

function toPlace(latitude, longitude, accuracyM, address) {
  if (latitude === null || latitude === undefined) return null;
  return {
    latitude: toNumber(latitude),
    longitude: toNumber(longitude),
    accuracyM: toNumber(accuracyM),
    address: address ?? null,
  };
}

function toDayTypeOfRow(row) {
  return {
    id: row.day_type_id,
    code: row.dt_code ?? null,
    name: row.dt_name,
    icon: row.dt_icon ?? null,
    countsAs: row.dt_counts_as,
    visitsExpected: Boolean(row.dt_visits_expected),
    locationNeeded: Boolean(row.dt_location_needed),
    shownToReps: Boolean(row.dt_shown_to_reps),
    sortOrder: row.dt_sort_order,
  };
}

function toByType(list) {
  return (list || []).map((t) => ({
    code: t.code ?? null,
    singular: t.singular ?? "Other",
    plural: t.plural ?? "Others",
    count: t.count,
  }));
}

function visitsOf(row) {
  const done = row.done ?? 0;
  const planned = row.planned ?? 0;
  const plannedDone = row.planned_done ?? 0;
  return {
    done,
    planned,
    plannedDone,
    extra: Math.max(0, done - (row.done_planned ?? 0)),
    missed: Math.max(0, planned - plannedDone),
    byType: toByType(row.by_type),
  };
}

// Visits of the day not in the person's APPROVED monthly plan: counted only when they have one
// for that month and the company flags them (ctx.flagOffPlan, default on).
function offPlanCount(row, ctx) {
  if (!row.tp_approved || ctx.flagOffPlan === false) return 0;
  return visitsOf(row).extra;
}

// The APPROVED monthly plan day of the date, or null.
function planOf(row) {
  if (!row.tp_day_id) return null;
  return {
    areas: row.tp_areas || [],
    clients: row.tp_clients ?? 0,
    dayType: row.tp_day_type ?? null,
  };
}

function flagsOf(row, facts) {
  const visits = visitsOf(row);
  return flagsFor({
    farCount: row.far_count ?? 0,
    missed: visits.missed,
    visitsExpected: Boolean(row.dt_visits_expected),
    kmAuto: toNumber(row.km_auto),
    kmReported: toNumber(row.km_reported),
    kmEdited: kmEdited(row.km_auto, row.km_reported),
    late: facts.late,
    startMinutes: localMinutes(row.started_at, row.time_zone),
    sentLate: facts.sentLate,
    autoClosed: Boolean(row.auto_closed),
    offPlanCount: facts.offPlan,
  });
}

function placesOf(row) {
  return {
    start: toPlace(
      row.start_latitude,
      row.start_longitude,
      row.start_accuracy_m,
      row.start_address,
    ),
    end: toPlace(row.end_latitude, row.end_longitude, row.end_accuracy_m, row.end_address),
  };
}

function textFields(row) {
  return {
    stay: row.stay ?? null,
    highlight: row.highlight ?? null,
    meetingNote: row.meeting_note ?? null,
    leaveReason: row.leave_reason ?? null,
    note: row.note ?? null,
    offPlanReason: row.off_plan_reason ?? null,
  };
}

// ctx: { viewerId, rules, today, mayReview, flagOffPlan?, now? }.
function toWorkDayDto(row, ctx) {
  const facts = dayFacts(row);
  const timeZone = row.time_zone;
  const late = isLate(facts, ctx.rules, timeZone);
  const sentLate = isSentLate(facts, timeZone);
  const offPlan = offPlanCount(row, ctx);
  return {
    id: row.id,
    date: row.work_date,
    status: row.status,
    user: row.user_json,
    dayType: toDayTypeOfRow(row),
    travelMode: row.travel_mode_id ? { id: row.travel_mode_id, name: row.travel_mode_name } : null,
    startedAt: toIso(row.started_at),
    endedAt: toIso(row.ended_at),
    ...placesOf(row),
    autoClosed: Boolean(row.auto_closed),
    workedMinutes: workedMinutes(facts, ctx.now),
    late,
    kmAuto: toNumber(row.km_auto),
    kmReported: toNumber(row.km_reported),
    km: shownKm(row.km_auto, row.km_reported),
    kmEdited: kmEdited(row.km_auto, row.km_reported),
    ...textFields(row),
    areas: row.areas_json || [],
    companions: row.companions_json || [],
    visits: { ...visitsOf(row), offPlan },
    plan: planOf(row),
    flags: flagsOf(row, { late, sentLate, offPlan }),
    submittedAt: toIso(row.submitted_at),
    sentLate,
    // Who will review it: the person's direct manager ("Reports to").
    reviewer: row.manager_json ?? null,
    reviewedBy: row.reviewer_json ?? null,
    reviewedAt: toIso(row.reviewed_at),
    reviewNote: row.review_note ?? null,
    ...capabilities(facts, { ...ctx, timeZone }),
  };
}

module.exports = {
  toWorkDayDto, dayFacts, toPlace, visitsOf, offPlanCount,
};
