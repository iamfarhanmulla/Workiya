// Pure helpers for the dashboard ("_components" is private: no route).
import { STATUSES } from "../activities/_components/activityConfig";

// The browser's local calendar day as an ISO UTC range, for the API's
// dateFrom/dateTo filter on DueAtUtc.
export function dayRange(now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
  end.setMilliseconds(-1);
  return { dateFrom: start.toISOString(), dateTo: end.toISOString() };
}

// Counts per status. "Planned" leaves out cancelled activities, so a cancelled
// visit does not lower anyone's completion rate.
export function summarize(items) {
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  items.forEach((a) => {
    if (a.status in byStatus) byStatus[a.status] += 1;
  });
  const planned = items.length - byStatus.Cancelled;
  const completion = planned ? Math.round((byStatus.Completed / planned) * 100) : 0;
  return { byStatus, planned, completion };
}

// One row per assignee: planned, done and missed today, best completion first.
export function byRep(items) {
  const reps = new Map();
  items.forEach((a) => {
    if (a.status === "Cancelled") return;
    const key = a.assignedTo ?? "unassigned";
    const rep = reps.get(key) ?? {
      id: key, name: a.assignedToName || "Unassigned", planned: 0, done: 0, missed: 0,
    };
    rep.planned += 1;
    if (a.status === "Completed") rep.done += 1;
    if (a.status === "Missed") rep.missed += 1;
    reps.set(key, rep);
  });
  return [...reps.values()]
    .map((r) => ({ ...r, pct: Math.round((r.done / r.planned) * 100) }))
    .sort((a, b) => b.pct - a.pct || b.planned - a.planned || a.name.localeCompare(b.name));
}

// Meter colour for a completion percentage.
export function completionTone(pct) {
  if (pct >= 85) return "success";
  if (pct >= 60) return "warning";
  return "danger";
}

// The working day the hero and the field timeline measure against (local hours).
export const WORKDAY = Object.freeze({ start: 9, end: 19 });

const sameDay = (a, b) => a.getFullYear() === b.getFullYear()
  && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

// Share (0–100) of the 9:00–19:00 working day that has passed: where an even pace would be.
export function expectedShare(now = new Date()) {
  const hours = now.getHours() + now.getMinutes() / 60;
  const share = (hours - WORKDAY.start) / (WORKDAY.end - WORKDAY.start);
  return Math.round(Math.min(1, Math.max(0, share)) * 100);
}

// 0 -> "12 am", 9 -> "9 am", 13 -> "1 pm".
export function hourLabel(hour) {
  return `${hour % 12 || 12} ${hour < 12 ? "am" : "pm"}`;
}

// Local time an activity was completed today, or null (not completed, or on another day).
export function completedToday(activity, now = new Date()) {
  if (activity.status !== "Completed" || !activity.completedAtUtc) return null;
  const at = new Date(activity.completedAtUtc);
  return sameDay(at, now) ? at : null;
}

// Completions per local hour today, from 9 am (or an earlier completion) to the current hour
// (or a later completion). The bar for the current hour has now: true.
export function hourlyCompletions(items, now = new Date()) {
  const hours = items.map((a) => completedToday(a, now)).filter(Boolean).map((d) => d.getHours());
  const current = now.getHours();
  const first = Math.min(WORKDAY.start, ...hours);
  const last = Math.max(Math.min(current, WORKDAY.end - 1), ...hours);
  if (last < first) return [];
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const hour = first + i;
    return {
      label: hourLabel(hour),
      value: hours.filter((h) => h === hour).length,
      now: hour === current,
    };
  });
}

// A steady avatar colour per person, so the same person looks the same in every card.
const AVATAR_TONES = ["", "teal", "amber", "blue", "rose", "slate"];
export function avatarTone(id) {
  const sum = [...String(id ?? "")].reduce((total, ch) => total + ch.charCodeAt(0), 0);
  return AVATAR_TONES[sum % AVATAR_TONES.length];
}

// "Good morning" / "Good afternoon" / "Good evening" for a local hour (0-23).
export function greeting(hour) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
