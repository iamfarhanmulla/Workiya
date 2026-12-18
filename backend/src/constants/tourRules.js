// Monthly plans (tour programs): the rules a company starts with, statuses, change modes,
// reasons for a change and warning codes. A company without a tour_program_rules row uses
// DEFAULT_TOUR_RULES. The migration 20261218100000_WI-TBD_tour_programs uses the same defaults.

const TOUR_STATUSES = Object.freeze({
  NOT_STARTED: "NOT_STARTED",
  DRAFT: "DRAFT",
  SUBMITTED: "SUBMITTED",
  APPROVED: "APPROVED",
  SENT_BACK: "SENT_BACK",
});

// Statuses in which the person edits days freely.
const EDITABLE_STATUSES = Object.freeze([TOUR_STATUSES.DRAFT, TOUR_STATUSES.SENT_BACK]);

const CHANGE_MODES = Object.freeze({
  WITH_APPROVAL: "WITH_APPROVAL",
  NEVER: "NEVER",
  FREELY: "FREELY",
});

const CHANGE_STATUSES = Object.freeze({
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  DECLINED: "DECLINED",
  CANCELLED: "CANCELLED",
});

const REASONS = Object.freeze({
  CLIENT_AVAILABILITY: "Client available only that day",
  MEETING: "Meeting or training called",
  LEAVE: "Leave",
  ROUTE_CHANGE: "Area or route change",
  OTHER: "Other",
});
const REASON_CODES = Object.freeze(Object.keys(REASONS));

const DEFAULT_TOUR_RULES = Object.freeze({
  approvalRequired: true,
  sendByDay: 25,
  changeMode: CHANGE_MODES.WITH_APPROVAL,
  createPlannedVisits: true,
  jointOnManagerPlan: true,
  autoFillMaxAreas: 2,
  maxVisitsPerDay: 12,
  minVisitsPerDay: 8,
  minFieldDays: 18,
  minCoveragePct: 90,
  topCategoryIds: Object.freeze([]),
  flagOffPlan: true,
  farAreaKm: 15,
  activityTypeId: null,
});

const WARNING_CODES = Object.freeze({
  DAY_TOO_MANY: "DAY_TOO_MANY",
  DAY_TOO_FEW: "DAY_TOO_FEW",
  DAY_TOO_MANY_AREAS: "DAY_TOO_MANY_AREAS",
  AREAS_FAR: "AREAS_FAR",
  DAY_NOT_PLANNED: "DAY_NOT_PLANNED",
  FEW_FIELD_DAYS: "FEW_FIELD_DAYS",
  LOW_COVERAGE: "LOW_COVERAGE",
  TOP_CATEGORY_SHORT: "TOP_CATEGORY_SHORT",
});

const TOUR_EVENTS = Object.freeze({
  CREATED: "CREATED",
  COPIED: "COPIED",
  AUTO_FILLED: "AUTO_FILLED",
  DAY_SAVED: "DAY_SAVED",
  DAY_CLEARED: "DAY_CLEARED",
  SENT: "SENT",
  WITHDRAWN: "WITHDRAWN",
  APPROVED: "APPROVED",
  SENT_BACK: "SENT_BACK",
  CHANGE_REQUESTED: "CHANGE_REQUESTED",
  CHANGE_APPROVED: "CHANGE_APPROVED",
  CHANGE_DECLINED: "CHANGE_DECLINED",
  CHANGE_CANCELLED: "CHANGE_CANCELLED",
  DAY_CHANGED: "DAY_CHANGED",
  REMINDED: "REMINDED",
});

// The current month and the next two can be planned.
const PLANNABLE_MONTHS_AHEAD = 2;
const MAX_CLIENTS_PER_DAY = 50;
// Joint working: people up the planner's "Reports to" chain, at most this many levels.
const MAX_MANAGER_LEVELS = 10;
// Visits a planned visit is due at, local time.
const PLANNED_DUE_TIME = "18:00";

module.exports = {
  TOUR_STATUSES,
  EDITABLE_STATUSES,
  CHANGE_MODES,
  CHANGE_STATUSES,
  REASONS,
  REASON_CODES,
  DEFAULT_TOUR_RULES,
  WARNING_CODES,
  TOUR_EVENTS,
  PLANNABLE_MONTHS_AHEAD,
  MAX_CLIENTS_PER_DAY,
  MAX_MANAGER_LEVELS,
  PLANNED_DUE_TIME,
};
