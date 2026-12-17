// Small date and label helpers for the manager's daily report and attendance pages.
import { fmtDay, fmtTime } from "@/lib/workDays";

const pad = (n) => String(n).padStart(2, "0");

// A Date -> 'YYYY-MM-DD' in the browser's local time.
export function dateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// The date `days` before or after a Date.
export function shiftDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export const RANGES = Object.freeze([
  { value: "7d", label: "Last 7 days" },
  { value: "month", label: "This month" },
  { value: "lastMonth", label: "Last month" },
  { value: "any", label: "Any date" },
]);

// A range preset -> { dateFrom, dateTo } (empty for "any").
export function rangeDates(range, today = new Date()) {
  const y = today.getFullYear();
  const m = today.getMonth();
  if (range === "7d") return { dateFrom: dateKey(shiftDays(today, -6)), dateTo: dateKey(today) };
  if (range === "month") return { dateFrom: dateKey(new Date(y, m, 1)), dateTo: dateKey(today) };
  if (range === "lastMonth") {
    return { dateFrom: dateKey(new Date(y, m - 1, 1)), dateTo: dateKey(new Date(y, m, 0)) };
  }
  return {};
}

// "Today, 6:42 pm", "Yesterday, 9:58 pm" or "14 Dec, 9:10 am"; "—" when not sent.
export function sentLabel(iso, now = new Date()) {
  if (!iso) return "—";
  const day = dateKey(new Date(iso));
  if (day === dateKey(now)) return `Today, ${fmtTime(iso)}`;
  if (day === dateKey(shiftDays(now, -1))) return `Yesterday, ${fmtTime(iso)}`;
  return `${fmtDay(day)}, ${fmtTime(iso)}`;
}

// "TBM · Thane" from a Person's designation and branch (null when neither is known).
export function personSub(person) {
  const parts = [person?.designation, person?.branch].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

// The last `count` months, newest first: [{ value: 'YYYY-MM', label: 'December 2026' }].
export function monthOptions(today = new Date(), count = 12) {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    return {
      value: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`,
      label: d.toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
    };
  });
}
