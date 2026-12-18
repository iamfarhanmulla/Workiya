// Daily reports (work days) and attendance: the rules a company starts with, the built-in day
// types and travel modes. A company without an attendance_rules row uses DEFAULT_RULES. The
// migration 20261217120000_WI-TBD_daily_reports_attendance seeds the same built-ins.

const DAY_STATUSES = Object.freeze({
  IN_PROGRESS: "IN_PROGRESS",
  SUBMITTED: "SUBMITTED",
  APPROVED: "APPROVED",
  SENT_BACK: "SENT_BACK",
  AUTO_CLOSED: "AUTO_CLOSED",
});

// Sent days: the person ended the day and sent it at least once.
const SENT_STATUSES = Object.freeze(["SUBMITTED", "APPROVED", "SENT_BACK"]);

const COUNTS_AS = Object.freeze({ PRESENT: "PRESENT", LEAVE: "LEAVE", HOLIDAY: "HOLIDAY" });

const REVIEWERS = Object.freeze(["DIRECT_MANAGER", "ANY_MANAGER_ABOVE"]);

const DEFAULT_RULES = Object.freeze({
  weekOff: Object.freeze([0]),
  lateAfter: "10:30",
  fullDayMinutes: 420,
  halfDayMinutes: 240,
  autoCloseAt: "23:59",
  sendWithinDays: 2,
  editAfterSend: true,
  finishYesterdayFirst: true,
  locationRequired: true,
  farVisitMeters: 500,
  kmAuto: true,
  reviewer: "DIRECT_MANAGER",
});

const dayType = (code, name, icon, countsAs, visitsExpected, locationNeeded, sortOrder) => (
  Object.freeze({
    code, name, icon, countsAs, visitsExpected, locationNeeded, shownToReps: true, sortOrder,
  }));

const BUILT_IN_DAY_TYPES = Object.freeze([
  dayType("FIELD", "Field work", "route", "PRESENT", true, true, 1),
  dayType("MEETING", "Meeting", "groups", "PRESENT", false, true, 2),
  dayType("OFFICE", "Office work", "apartment", "PRESENT", false, true, 3),
  dayType("TRAINING", "Training", "school", "PRESENT", false, true, 4),
  dayType("LEAVE", "Leave", "beach_access", "LEAVE", false, false, 5),
  dayType("HOLIDAY", "Holiday", "event_available", "HOLIDAY", false, false, 6),
]);

const BUILT_IN_CODES = Object.freeze(BUILT_IN_DAY_TYPES.map((t) => t.code));

const DEFAULT_TRAVEL_MODES = Object.freeze([
  Object.freeze({ name: "Bike", sortOrder: 1 }),
  Object.freeze({ name: "Car", sortOrder: 2 }),
  Object.freeze({ name: "Public transport", sortOrder: 3 }),
]);

const FLAG_CODES = Object.freeze({
  FAR_VISIT: "FAR_VISIT",
  PLAN_MISSED: "PLAN_MISSED",
  KM_EDITED: "KM_EDITED",
  LATE: "LATE",
  AUTO_CLOSED: "AUTO_CLOSED",
  OFF_PLAN: "OFF_PLAN",
});

// Companions picked for a day or a visit.
const MAX_COMPANIONS = 10;

module.exports = {
  DAY_STATUSES,
  SENT_STATUSES,
  COUNTS_AS,
  REVIEWERS,
  DEFAULT_RULES,
  BUILT_IN_DAY_TYPES,
  BUILT_IN_CODES,
  DEFAULT_TRAVEL_MODES,
  FLAG_CODES,
  MAX_COMPANIONS,
};
