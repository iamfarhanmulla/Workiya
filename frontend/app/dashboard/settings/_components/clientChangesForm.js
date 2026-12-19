// Form helpers for Settings -> Client changes.
import { DEFAULT_CLIENT_CHANGE_RULES } from "@/lib/clientChanges";

export const MAX_REASONS = 20;
export const MAX_REASON_LENGTH = 60;

export const APPROVERS = Object.freeze([
  { value: "MANAGER", label: "Reporting manager" },
  { value: "ADMINS", label: "Admins only" },
]);

export const APPROVER_HELP = Object.freeze({
  MANAGER: "Anyone above the person in the team tree, or an admin, can answer.",
  ADMINS: "Only the company's admins answer requests.",
});

export const MANAGER_MODES = Object.freeze([
  { value: false, label: "Straight away" },
  { value: true, label: "Need their manager's approval" },
]);

export const MANAGER_HELP = Object.freeze({
  false: "Managers change their team's clients directly, as before.",
  true: "Managers send requests too; their own manager or an admin answers.",
});

export function toForm(rules) {
  const r = { ...DEFAULT_CLIENT_CHANGE_RULES, ...(rules || {}) };
  return { ...r, removalReasons: [...r.removalReasons] };
}

const cleanReasons = (list) => [...new Set(list.map((r) => r.trim()).filter(Boolean))];

// What stops saving, or "" when the rules can be saved.
export function checkForm(form) {
  const reasons = cleanReasons(form.removalReasons);
  if (reasons.length === 0) return "Keep at least one reason for removing.";
  if (reasons.length > MAX_REASONS) return `Use at most ${MAX_REASONS} reasons.`;
  if (reasons.some((r) => r.length > MAX_REASON_LENGTH)) {
    return `Keep each reason under ${MAX_REASON_LENGTH} letters.`;
  }
  return "";
}

// The PUT body's rules: switches as booleans and the reasons trimmed, without repeats.
export function toBody(form) {
  return {
    enabled: Boolean(form.enabled),
    allowAdd: Boolean(form.allowAdd),
    allowEdit: Boolean(form.allowEdit),
    allowRemove: Boolean(form.allowRemove),
    approver: form.approver === "ADMINS" ? "ADMINS" : "MANAGER",
    managerChangesNeedApproval: Boolean(form.managerChangesNeedApproval),
    duplicateCheck: Boolean(form.duplicateCheck),
    removalReasons: cleanReasons(form.removalReasons),
  };
}
