// Form helpers for Settings -> Client locations (stored with the client change rules).
import { DEFAULT_LOCATION_RULES } from "@/lib/clientLocations";

export const ACCURACY_RANGE = Object.freeze({ min: 5, max: 500 });
export const NEAR_RANGE = Object.freeze({ min: 0, max: 500 });

export const UNTAGGED_MODES = Object.freeze([
  { value: "ASK", label: "Ask to tag" },
  { value: "MUST", label: "Must tag" },
  { value: "NONE", label: "Don't ask" },
]);

// Numbers are kept as text while typing.
export function toForm(rules) {
  const r = { ...DEFAULT_LOCATION_RULES, ...(rules || {}) };
  return {
    allowTag: Boolean(r.allowTag),
    firstTagNeedsApproval: Boolean(r.firstTagNeedsApproval),
    tagAccuracyM: String(r.tagAccuracyM),
    untaggedVisitMode: r.untaggedVisitMode,
    nearClientWarnM: String(r.nearClientWarnM),
  };
}

const whole = (v) => /^\d+$/.test(String(v).trim());
const inRange = (v, { min, max }) => whole(v) && Number(v) >= min && Number(v) <= max;

// What stops saving, or "" when the form can be saved.
export function checkForm(form) {
  if (!inRange(form.tagAccuracyM, ACCURACY_RANGE)) {
    return `GPS accuracy must be ${ACCURACY_RANGE.min} to ${ACCURACY_RANGE.max} m.`;
  }
  if (!inRange(form.nearClientWarnM, NEAR_RANGE)) {
    return `The nearby warning must be ${NEAR_RANGE.min} to ${NEAR_RANGE.max} m.`;
  }
  return "";
}

// The location fields of the rules.
export function toLocationRules(form) {
  return {
    allowTag: Boolean(form.allowTag),
    firstTagNeedsApproval: Boolean(form.firstTagNeedsApproval),
    tagAccuracyM: Number(form.tagAccuracyM),
    untaggedVisitMode: UNTAGGED_MODES.some((m) => m.value === form.untaggedVisitMode)
      ? form.untaggedVisitMode : "ASK",
    nearClientWarnM: Number(form.nearClientWarnM),
  };
}

// The PUT body's rules: the saved client change rules (read just before saving, so the
// Client changes section's own edits are kept) with the location fields replaced.
export const toBody = (current, form) => ({ ...current, ...toLocationRules(form) });
