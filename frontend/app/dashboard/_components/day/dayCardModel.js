// Pure helpers for the employee's day card on the dashboard: which state the card is in,
// what kind of day a day type is, and the body / problems of "Start my day".

// How many people can be picked under "Working with" / "Who came with you?".
export const MAX_COMPANIONS = 5;

// Generic leave reasons (any industry); "Other" asks for a short note instead.
export const LEAVE_REASONS = Object.freeze([
  "Unwell", "Personal work", "Family function", "Emergency", "Other",
]);

const SENT_VIEWS = Object.freeze({
  IN_PROGRESS: "STARTED",
  SUBMITTED: "SENT",
  SENT_BACK: "SENT_BACK",
  APPROVED: "APPROVED",
  AUTO_CLOSED: "UNSENT",
});

// Unsent past days split into the ones that can still be sent (open) and the locked ones
// (the time to send them is over; only a manager can unlock them).
export function splitPending(pending = []) {
  return {
    open: pending.filter((d) => !d.locked),
    locked: pending.filter((d) => d.locked),
  };
}

// The card's state from GET /days/today:
// START (not started), PENDING (an unsent past day that can still be sent blocks starting
// today; locked days never do), STARTED, SENT, SENT_BACK, APPROVED or UNSENT (today's day
// was closed automatically and must be sent).
export function cardView(today) {
  if (today?.day) return SENT_VIEWS[today.day.status] || "SENT";
  const { open } = splitPending(today?.pending || []);
  if (open.length > 0 && today?.rules?.finishYesterdayFirst !== false) return "PENDING";
  return "START";
}

// FIELD (visits expected), OTHER (present, no visits: meeting, office, training) or
// AWAY (leave / holiday: no location, sent at once).
export function dayKind(dayType) {
  if (!dayType) return null;
  if (dayType.countsAs !== "PRESENT") return "AWAY";
  return dayType.visitsExpected ? "FIELD" : "OTHER";
}

export function needsLocation(dayType, rules) {
  return Boolean(dayType?.locationNeeded) && rules?.locationRequired !== false;
}

export const BLANK_START = Object.freeze({
  dayTypeId: null,
  travelModeId: null,
  companionIds: Object.freeze([]),
  meetingNote: "",
  leaveReason: "",
  otherReason: "",
  note: "",
});

const trimmed = (text) => (text || "").trim() || undefined;

function leaveReason(form) {
  if (form.leaveReason === "Other") return trimmed(form.otherReason) || "Other";
  return trimmed(form.leaveReason);
}

// POST /days/start body. place: the device location { latitude, longitude, accuracyM } or null.
export function startBody(form, dayType, place) {
  const kind = dayKind(dayType);
  const body = { dayTypeId: form.dayTypeId };
  if (kind === "AWAY") {
    return { ...body, leaveReason: leaveReason(form), note: trimmed(form.note) };
  }
  if (form.travelModeId) body.travelModeId = form.travelModeId;
  if (form.companionIds.length) body.companionIds = [...form.companionIds];
  if (kind === "OTHER") body.meetingNote = trimmed(form.meetingNote);
  if (place) {
    body.latitude = place.latitude;
    body.longitude = place.longitude;
    body.accuracyM = place.accuracyM ?? null;
  }
  return body;
}

// What still stops the day from starting ("" when nothing does).
export function startProblem(form, dayType, rules, place) {
  if (!dayType) return "Choose what kind of day it is.";
  const kind = dayKind(dayType);
  if (kind === "AWAY" && dayType.countsAs === "LEAVE" && !form.leaveReason) {
    return "Choose a reason for the leave.";
  }
  if (kind !== "AWAY" && needsLocation(dayType, rules) && !place) {
    return "Your location is needed to start the day.";
  }
  return "";
}

// Whole minutes from an ISO time to now (never negative); null without a start.
export function minutesSince(iso, now = new Date()) {
  if (!iso) return null;
  return Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60000));
}

// Who reviews the day: the reviewer once reviewed, else the manager the server names
// (WorkDay.reviewer, when the API sends it). null when unknown.
export function reviewerName(day) {
  return day?.reviewedBy?.name || day?.reviewer?.name || null;
}

export function firstName(name) {
  return name ? name.split(" ")[0] : null;
}

// Plan progress: planned visits done of planned (0..100), null when nothing was planned.
export function planPct(visits) {
  if (!visits?.planned) return null;
  return Math.min(100, Math.round((visits.plannedDone / visits.planned) * 100));
}

const utc = (date) => {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

// Whole days from one 'YYYY-MM-DD' to another (company dates, no time zone shift).
export function daysBetween(from, to) {
  if (!from || !to) return null;
  return Math.round((utc(to) - utc(from)) / 86400000);
}

// "yesterday" or "Wed 16 Dec"-style words for a pending day, given today's date.
export function dayName(date, today, fmt) {
  return daysBetween(date, today) === 1 ? "yesterday" : fmt(date, true);
}

// How long is left to send a day: "must be sent today", "… within 2 days" or "locked".
export function sendWindow(day, today, rules) {
  if (day.locked) return "locked · ask your manager to unlock it";
  const within = rules?.sendWithinDays;
  if (!within) return "waiting to be sent";
  const left = within - (daysBetween(day.date, today) ?? 0);
  if (left <= 0) return "must be sent today";
  return `must be sent within ${left} ${left === 1 ? "day" : "days"}`;
}

// A company word in running text: "Daily report" -> "daily report", but "DCR" stays "DCR".
export function lowerWord(word = "") {
  return /^[A-Z]{2}/.test(word) ? word : word.toLowerCase();
}
