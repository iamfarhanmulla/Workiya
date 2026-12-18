// Report detail: texts and links worked out from one WorkDay (GET /days/:id).
import { fmtKm, fmtMinutes, fmtTime } from "@/lib/workDays";

// 40 -> "40 m"; 3820 -> "3.8 km"; null -> null.
export function fmtDistance(metres) {
  if (metres === null || metres === undefined) return null;
  return metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(1)} km`;
}

const point = (p) => (p && p.latitude != null ? `${p.latitude},${p.longitude}` : null);

// Google Maps directions through the day's points in time order: start, each visit
// check-in that has a location, end. null when there are fewer than two points.
export function routeUrl(day) {
  const stops = [
    point(day.start),
    ...(day.visitList || []).map((v) => point(v.checkIn)),
    point(day.end),
  ].filter(Boolean);
  if (stops.length < 2) return null;
  const params = new URLSearchParams({
    api: "1", origin: stops[0], destination: stops[stops.length - 1], travelmode: "driving",
  });
  const middle = stops.slice(1, -1);
  if (middle.length) params.set("waypoints", middle.join("|"));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

// The plan pill of a visit row: Not done / Planned / Extra.
export function planPill(visit) {
  if (!visit.done) return { label: "Not done", tone: "warning" };
  return visit.planned ? { label: "Planned", tone: "neutral" } : { label: "Extra", tone: "info" };
}

// The plan pill when the day has an approved monthly plan: Planned / Not in plan / Planned,
// not done (a visit outside the plan with no off-plan mark stays Extra).
export function tourPlanPill(visit) {
  if (!visit.done) return { label: "Planned, not done", tone: "danger", icon: "event_busy" };
  if (visit.offPlan) return { label: "Not in plan", tone: "warning", icon: "route-off" };
  return visit.planned ? { label: "Planned", tone: "neutral" } : { label: "Extra", tone: "info" };
}

// "Field work · Indiranagar, Koramangala · 9 clients" for the day's approved plan, or null.
// clients: the company's word for many clients, in a sentence.
export function planText(plan, clients = "clients") {
  if (!plan) return null;
  const parts = [plan.dayType, (plan.areas || []).join(", ")];
  if (plan.clients > 0) parts.push(`${plan.clients} ${clients}`);
  return parts.filter(Boolean).join(" · ") || null;
}

// Who was met, most first: { value, unit, note } from visits.byType.
export function whoWasMet(byType = []) {
  const sorted = [...byType].sort((a, b) => b.count - a.count);
  if (!sorted.length) return { value: 0, unit: "", note: "nobody met" };
  const [first, ...rest] = sorted;
  const name = (t) => (t.count === 1 ? t.singular : t.plural);
  return {
    value: first.count,
    unit: name(first),
    note: rest.map((t) => `${t.count} ${name(t)}`).join(" · ") || "only this type",
  };
}

// "8 of 9 planned · 2 extra", "3 extra" or "no plan for the day".
export function visitsNote(v = {}) {
  if (v.planned > 0) return `${v.plannedDone} of ${v.planned} planned · ${v.extra} extra`;
  return v.extra > 0 ? `${v.extra} extra` : "no plan for the day";
}

// The four KPI cards' plain values.
export function kpiValues(day) {
  const span = day.startedAt
    ? `${fmtTime(day.startedAt)} – ${fmtTime(day.endedAt)}`
    : "not started";
  const how = day.kmEdited
    ? `changed by hand (worked out ${fmtKm(day.kmAuto)})`
    : "worked out from locations";
  return {
    worked: fmtMinutes(day.workedMinutes),
    span,
    travelNote: [day.travelMode?.name, day.km == null ? null : how].filter(Boolean).join(" · ")
      || "no travel",
  };
}

export const HISTORY = Object.freeze({
  STARTED: { label: "Day started", icon: "play_circle" },
  ENDED: { label: "Day ended", icon: "stop_circle" },
  AUTO_CLOSED: { label: "Closed automatically", icon: "timer_off" },
  SENT: { label: "Sent for review", icon: "send" },
  EDITED: { label: "Edited", icon: "edit" },
  APPROVED: { label: "Approved", icon: "check_circle" },
  SENT_BACK: { label: "Sent back", icon: "undo" },
  UNLOCKED: { label: "Unlocked", icon: "lock_open" },
});

// The API sends the history oldest first; the card shows it newest first (the latest step on
// top). Steps at the same time keep their order reversed (sent above ended).
export function newestFirst(history = []) {
  return history.map((h, i) => ({ h, i }))
    .sort((a, b) => (new Date(b.h.at) - new Date(a.h.at)) || b.i - a.i)
    .map(({ h }) => h);
}

export const STAY = Object.freeze({ HQ: "At HQ", OUTSTATION: "Outstation" });

// The link a person uses to fix, edit or send their own report, or null.
export function ownAction(day) {
  const href = `/dashboard/daily-reports/end?id=${day.id}`;
  if (day.status === "SENT_BACK" && (day.canEdit || day.canSend)) {
    return { href, label: "Fix and send again" };
  }
  if (day.canSend) return { href, label: "Check & send" };
  if (day.canEdit) return { href, label: "Edit" };
  return null;
}
