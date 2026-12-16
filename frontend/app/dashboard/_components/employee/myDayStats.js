// Pure helpers for the employee dashboard (My day). Days are the browser's local days,
// sent to the API as ISO UTC ranges for its dateFrom/dateTo filter on DueAtUtc.

const OPEN = new Set(["Pending", "InProgress"]);

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

// From a local midnight up to (not including) another one.
function rangeOf(from, toExclusive) {
  return {
    dateFrom: from.toISOString(),
    dateTo: new Date(toExclusive.getTime() - 1).toISOString(),
  };
}

export function monthRange(now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  return rangeOf(start, new Date(now.getFullYear(), now.getMonth() + 1, 1));
}

// Last month from its first day up to the same day of the month (or its last day), so a
// month so far is compared with the same stretch of the month before.
export function lastMonthToDate(now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastDay = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
  const day = Math.min(now.getDate(), lastDay);
  return rangeOf(start, new Date(start.getFullYear(), start.getMonth(), day + 1));
}

export function lastMonthName(now = new Date()) {
  return new Date(now.getFullYear(), now.getMonth() - 1, 1)
    .toLocaleDateString("en-IN", { month: "long" });
}

// Tomorrow and the `days` - 1 days after it.
export function nextDaysRange(now = new Date(), days = 7) {
  const tomorrow = addDays(startOfDay(now), 1);
  return rangeOf(tomorrow, addDays(tomorrow, days));
}

// The last `count` working days (Monday to Saturday, as plan generation counts them)
// up to today, oldest first, as local midnights.
export function workingDays(now = new Date(), count = 5) {
  const days = [];
  let day = startOfDay(now);
  while (days.length < count) {
    if (day.getDay() !== 0) days.unshift(day);
    day = addDays(day, -1);
  }
  return days;
}

export function daysRange(days) {
  return rangeOf(days[0], addDays(days[days.length - 1], 1));
}

// Completed activities per day (by due day), one bar per day; today's bar reads "Today".
export function completedPerDay(items, days, now = new Date()) {
  const counts = new Map(days.map((d) => [dayKey(d), 0]));
  items.forEach((a) => {
    if (a.status !== "Completed" || !a.dueAtUtc) return;
    const key = dayKey(new Date(a.dueAtUtc));
    if (counts.has(key)) counts.set(key, counts.get(key) + 1);
  });
  const today = dayKey(now);
  return days.map((d) => ({
    label: dayKey(d) === today ? "Today" : d.toLocaleDateString("en-IN", { weekday: "short" }),
    value: counts.get(dayKey(d)),
  }));
}

export const byDue = (a, b) => new Date(a.dueAtUtc) - new Date(b.dueAtUtc);

// The first activity still to do (pending or in progress), by due time.
export function nextUp(items) {
  return items.filter((a) => OPEN.has(a.status) && a.dueAtUtc).sort(byDue)[0] || null;
}

// Share of today's planned (not cancelled) activities due by now: where the day should be.
export function expectedByNow(items, now = new Date()) {
  const planned = items.filter((a) => a.status !== "Cancelled");
  if (planned.length === 0) return 0;
  const due = planned.filter((a) => a.dueAtUtc && new Date(a.dueAtUtc) <= now).length;
  return Math.round((due / planned.length) * 100);
}

// Percentage change, or null when there is nothing to compare with.
export function changePct(current, previous) {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100);
}

// "Thu, 17 Dec, 10:30 am"
export function fmtDayTime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-IN", {
    weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
  });
}
