// Pure helpers for the end / send / fix page of a work day: the form it starts from, the body
// it sends and what still stops it from being sent.

// Generic reasons for a planned visit that was not done (any industry). "Other" asks for text.
export const MISSED_REASONS = Object.freeze([
  "Client not available", "Closed", "Ran out of time", "Rescheduled", "Other",
]);

const OTHER = "Other";

// Planned visits of the day that were not done.
export function missedVisits(day) {
  return (day?.visitList || []).filter((v) => v.planned && !v.done);
}

// Visits of the day that were not in the approved monthly plan (the API marks them offPlan).
export function offPlanVisits(day) {
  return (day?.visitList || []).filter((v) => v.offPlan);
}

// How many visits were outside the approved plan: the API's count (visits.offPlan), else the
// marked rows.
export function offPlanCount(day) {
  return Number(day?.visits?.offPlan ?? offPlanVisits(day).length) || 0;
}

// Whether the page must ask why: a day with visits expected that has visits outside the plan.
export const needsOffPlanReason = (day) => Boolean(day?.dayType?.visitsExpected)
  && offPlanCount(day) > 0;

const REASON_PREFIX = "offPlanReason: ";

// The API's "offPlanReason: <text>" validation message -> "<text>" (other messages as they are).
export const serverMessage = (message = "") => (message.startsWith(REASON_PREFIX)
  ? message.slice(REASON_PREFIX.length) : message);

// A saved reason -> { choice, other } for the dropdown and the free text.
function splitReason(reason) {
  if (!reason) return { choice: "", other: "" };
  if (MISSED_REASONS.includes(reason)) return { choice: reason, other: "" };
  return { choice: OTHER, other: reason };
}

const kmOf = (day) => day.kmReported ?? day.km ?? day.kmAuto ?? null;

export function initialForm(day) {
  const reasons = Object.fromEntries(
    missedVisits(day).map((v) => [v.activityId, splitReason(v.reason)]),
  );
  const km = kmOf(day);
  return {
    km: km === null ? "" : String(km),
    editingKm: false,
    areaIds: (day.areas || []).map((a) => a.id),
    stay: day.stay || "",
    highlight: day.highlight || "",
    offPlanReason: day.offPlanReason || "",
    reasons,
  };
}

function reasonText(entry) {
  if (!entry?.choice) return "";
  return entry.choice === OTHER ? (entry.other || "").trim() : entry.choice;
}

// POST /days/:id/end or PATCH /days/:id body. place: the end location (IN_PROGRESS days only).
export function endBody(form, day, place) {
  const body = {
    areaIds: form.areaIds,
    stay: form.stay || null,
    highlight: form.highlight.trim() || null,
    missedReasons: missedVisits(day)
      .map((v) => ({ activityId: v.activityId, reason: reasonText(form.reasons[v.activityId]) }))
      .filter((r) => r.reason),
  };
  if (needsOffPlanReason(day)) body.offPlanReason = (form.offPlanReason || "").trim() || null;
  const km = form.km === "" ? null : Number(form.km);
  if (km !== null && km !== kmOf(day)) body.kmReported = km;
  if (place && day.status === "IN_PROGRESS") {
    body.latitude = place.latitude;
    body.longitude = place.longitude;
    body.accuracyM = place.accuracyM ?? null;
  }
  return body;
}

// Why some visits were outside the approved plan, when the day has such visits and no reason.
function offPlanProblem(form, day, plan) {
  const count = offPlanCount(day);
  if (!needsOffPlanReason(day) || (form.offPlanReason || "").trim()) return "";
  return `Say why ${count === 1 ? "a visit was" : `${count} visits were`} not in your ${plan}.`;
}

// What still stops the day from being sent ("" when nothing does). plan: the company's word
// for the monthly plan, in a sentence.
export function endProblem(form, day, plural = "visits", plan = "plan") {
  if (day.dayType?.visitsExpected) {
    const missing = missedVisits(day).filter((v) => !reasonText(form.reasons[v.activityId]));
    if (missing.length === 1) {
      return `Say why ${missing[0].client?.name || "a planned visit"} wasn't done.`;
    }
    if (missing.length > 1) return `Say why ${missing.length} planned ${plural} weren't done.`;
    const offPlan = offPlanProblem(form, day, plan);
    if (offPlan) return offPlan;
  }
  if (form.km !== "") {
    const km = Number(form.km);
    if (!Number.isFinite(km) || km < 0 || km > 5000) {
      return "Enter the km as a number from 0 to 5000.";
    }
  }
  return "";
}

// The send button's words for the day's state. reviewer: the manager's first name, if known.
export function submitLabel(day, reviewer) {
  if (day.status === "AUTO_CLOSED") return "Send";
  if (day.status === "SENT_BACK") return "Send again";
  if (day.status === "SUBMITTED") return "Save changes";
  return reviewer ? `End day & send to ${reviewer}` : "End day & send";
}

// The toast back on the dashboard.
export function doneMessage(day, singular) {
  if (day.status === "SUBMITTED") return "Changes saved.";
  return `${singular} sent.`;
}

// Whether the page may change this day at all.
export function editable(day) {
  if (!day) return false;
  if (day.status === "IN_PROGRESS" || day.status === "AUTO_CLOSED") {
    return Boolean(day.canSend ?? true);
  }
  if (day.status === "SUBMITTED" || day.status === "SENT_BACK") return Boolean(day.canEdit);
  return false;
}

// Area chips: the person's own areas first, then the areas on the day and any picked from the
// list; the rest of the company's active areas can be added from a list.
// areas: [{ id, name, isActive, people: [{ id }] }]; selected: the chosen area ids.
export function areaChoices(areas, day, userId, selected = []) {
  const onDay = day.areas || [];
  const mine = areas.filter((a) => (a.people || []).some((p) => p.id === userId));
  const picked = areas.filter((a) => selected.includes(a.id));
  const chips = [...mine, ...onDay, ...picked].filter(
    (a, i, list) => list.findIndex((b) => b.id === a.id) === i,
  ).map((a) => ({ id: a.id, name: a.name }));
  const others = areas.filter((a) => a.isActive !== false && !chips.some((c) => c.id === a.id))
    .map((a) => ({ id: a.id, name: a.name }));
  return { chips, others };
}
