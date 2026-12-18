// Settings -> Monthly plans (tour programs): API rules <-> the form, and the checks before save.
import { DEFAULT_TOUR_RULES } from "@/lib/tourReview";

// Number fields with the range the API accepts (SPEC "tour_program_rules").
export const NUMBER_RANGES = Object.freeze({
  sendByDay: { min: 1, max: 28, name: "Send by day" },
  autoFillMaxAreas: { min: 1, max: 5, name: "Auto-fill areas a day" },
  maxVisitsPerDay: { min: 1, max: 50, name: "Too many visits" },
  minVisitsPerDay: { min: 0, max: 50, name: "Too few visits" },
  minFieldDays: { min: 0, max: 31, name: "Too few field days" },
  minCoveragePct: { min: 0, max: 100, name: "Low coverage" },
  farAreaKm: {
    min: 1, max: 500, name: "Areas far apart", decimal: true,
  },
});

export const CHANGE_MODES = Object.freeze([
  { value: "WITH_APPROVAL", label: "With approval" },
  { value: "NEVER", label: "Never" },
  { value: "FREELY", label: "Freely" },
]);

// What each change mode means, under the segmented control.
export const CHANGE_HELP = Object.freeze({
  WITH_APPROVAL: "The person sends a change request with a reason; the approved day stays until"
    + " a reviewer answers.",
  NEVER: "An approved plan cannot be changed.",
  FREELY: "The person changes future days of an approved plan straight away (the change is"
    + " kept in the history).",
});

// Rules -> form fields (numbers kept as text while the person types).
export function rulesToForm(rules) {
  const r = { ...DEFAULT_TOUR_RULES, ...rules };
  const numbers = Object.fromEntries(Object.keys(NUMBER_RANGES).map((k) => [k, String(r[k])]));
  return {
    ...r, ...numbers, topCategoryIds: [...(r.topCategoryIds || [])],
  };
}

// GET /tour-program-rules -> the form plus the choices it offers.
export function toForm(data = {}) {
  return {
    rules: rulesToForm(data.rules),
    categories: data.categories || [],
    activityTypes: data.activityTypes || [],
  };
}

// The form -> the rules PUT /tour-program-rules saves.
export function toBody(form) {
  const r = form.rules;
  const numbers = Object.fromEntries(Object.keys(NUMBER_RANGES).map((k) => [k, Number(r[k])]));
  return {
    approvalRequired: Boolean(r.approvalRequired),
    changeMode: r.changeMode,
    createPlannedVisits: Boolean(r.createPlannedVisits),
    jointOnManagerPlan: Boolean(r.jointOnManagerPlan),
    flagOffPlan: Boolean(r.flagOffPlan),
    topCategoryIds: r.topCategoryIds,
    activityTypeId: r.activityTypeId || null,
    ...numbers,
  };
}

function rangeProblem(key, value) {
  const {
    min, max, name, decimal,
  } = NUMBER_RANGES[key];
  const n = Number(value);
  const whole = decimal || Number.isInteger(n);
  if (value === "" || !Number.isFinite(n) || !whole || n < min || n > max) {
    return `${name}: enter a ${decimal ? "number" : "whole number"} from ${min} to ${max}.`;
  }
  return "";
}

// The first problem with the form, or "" when it can be saved.
export function checkForm(form) {
  const r = form.rules;
  const problem = Object.keys(NUMBER_RANGES).map((k) => rangeProblem(k, r[k])).find(Boolean);
  if (problem) return problem;
  if (Number(r.minVisitsPerDay) > Number(r.maxVisitsPerDay)) {
    return "Too few visits must not be more than too many visits.";
  }
  return "";
}
