// Pure helpers for "My attendance": the month calendar's weeks, month switching and labels.
import { MARK_META } from "@/lib/workDays";

const weekday = (date) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

// The month's dates -> weeks of 7 cells (Sunday first); cells outside the month are null.
export function calendarWeeks(dates) {
  if (!dates?.length) return [];
  const cells = [...Array(weekday(dates[0].date)).fill(null), ...dates];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

// 'YYYY-MM' moved by n months.
export function shiftMonth(key, n) {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

// 'YYYY-MM' -> "December 2026".
export function monthLabel(key) {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1))
    .toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}

export const markLabel = (mark) => MARK_META[mark]?.label || null;

// What a calendar cell says to a screen reader: "15 Dec · Present · late start".
export function cellLabel(cell, mark, fmt) {
  const parts = [fmt(cell.date, true)];
  if (cell.today) parts.push("today");
  if (mark?.mark && mark.mark !== "TODAY") parts.push(markLabel(mark.mark));
  if (!mark?.mark && cell.weekOff) parts.push("week off");
  if (mark?.late) parts.push("late start");
  return parts.join(" · ");
}

// The day to show first: today when it is in the month, else the last day with a mark.
export function firstSelected(data) {
  const today = data?.dates?.find((d) => d.today);
  if (today) return today.date;
  const marked = (data?.marks || []).filter((m) => m.mark && m.mark !== "WO");
  return marked.length ? marked[marked.length - 1].date : null;
}
