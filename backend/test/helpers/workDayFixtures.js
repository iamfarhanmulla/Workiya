// A work day row as repositories/workDaySql DAY_COLUMNS returns it (company 2, person 30,
// Asia/Kolkata), for unit tests of the daily report services.
const { DEFAULT_RULES } = require("../../src/constants/dayRules");

const PERSON = Object.freeze({
  id: 30, name: "Eve Employee", designation: "TBM", branch: "Pune", phone: null,
});
const MANAGER = Object.freeze({
  id: 20, name: "Max Manager", designation: "ASM", branch: "Pune", phone: null,
});

function dayRow(overrides = {}) {
  return {
    id: 5,
    company_id: 2,
    user_id: 30,
    work_date: "2026-12-17",
    status: "IN_PROGRESS",
    day_type_id: 1,
    travel_mode_id: null,
    travel_mode_name: null,
    started_at: new Date("2026-12-17T03:45:00Z"),
    start_latitude: 19.076,
    start_longitude: 72.8777,
    start_accuracy_m: 12,
    start_address: "Andheri",
    ended_at: null,
    end_latitude: null,
    end_longitude: null,
    end_accuracy_m: null,
    end_address: null,
    auto_closed: false,
    km_auto: null,
    km_reported: null,
    stay: null,
    highlight: null,
    meeting_note: null,
    leave_reason: null,
    note: null,
    submitted_at: null,
    reviewed_at: null,
    review_note: null,
    reviewed_by: null,
    unlocked_by: null,
    unlocked_at: null,
    time_zone: "Asia/Kolkata",
    user_json: PERSON,
    reviewer_json: null,
    unlocker_json: null,
    dt_code: "FIELD",
    dt_name: "Field work",
    dt_icon: "route",
    dt_counts_as: "PRESENT",
    dt_visits_expected: true,
    dt_location_needed: true,
    dt_shown_to_reps: true,
    dt_sort_order: 1,
    areas_json: [],
    companions_json: [],
    done: 0,
    done_planned: 0,
    far_count: 0,
    by_type: [],
    planned: 0,
    planned_done: 0,
    ...overrides,
  };
}

// dayContext() result for company 2 on 2026-12-17.
function dayCtx({ rules = {}, ...overrides } = {}) {
  const merged = { ...DEFAULT_RULES, ...rules };
  return {
    companyId: 2,
    timeZone: "Asia/Kolkata",
    today: "2026-12-17",
    rules: merged,
    stats: { farMeters: merged.farVisitMeters },
    ...overrides,
  };
}

module.exports = {
  PERSON, MANAGER, dayRow, dayCtx,
};
