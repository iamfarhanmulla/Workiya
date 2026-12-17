// Pure helpers for the field timeline: today's activities as blocks on a line per person.
import { WORKDAY, completedToday } from "../dashboardStats";

// A block covers half an hour on the line; activities of one status in the same
// half hour share a block ("3 Pending"), so a day of plans due 18:00 stays readable.
export const SLOT_HOURS = 0.5;

const hourOf = (date) => date.getHours() + date.getMinutes() / 60;

// When an activity sits on the line: when it was done today, else when it is due.
// Cancelled activities and ones without a time are left off.
export function blockTime(activity, now = new Date()) {
  if (activity.status === "Cancelled") return null;
  const done = completedToday(activity, now);
  if (done) return done;
  return activity.dueAtUtc ? new Date(activity.dueAtUtc) : null;
}

function addToSlot(slots, activity, at) {
  const slot = Math.floor(hourOf(at) / SLOT_HOURS) * SLOT_HOURS;
  const key = `${activity.status}@${slot}`;
  const block = slots.get(key) ?? {
    key, status: activity.status, hour: hourOf(at), at, names: [],
  };
  block.names.push(activity.accountName || activity.title || "");
  if (at < block.at) Object.assign(block, { at, hour: hourOf(at) });
  slots.set(key, block);
}

// One row per person (by name), each with its blocks in time order.
export function timelineRows(items, now = new Date()) {
  const people = new Map();
  items.forEach((activity) => {
    const at = blockTime(activity, now);
    if (!at) return;
    const id = activity.assignedTo ?? "unassigned";
    const person = people.get(id) ?? {
      id, name: activity.assignedToName || "Unassigned", slots: new Map(),
    };
    addToSlot(person.slots, activity, at);
    people.set(id, person);
  });
  return [...people.values()]
    .map(({ slots, ...person }) => ({
      ...person,
      blocks: [...slots.values()].sort((a, b) => a.hour - b.hour),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// The hours the line spans: the working day, widened to fit any block outside it.
export function timelineSpan(rows) {
  const hours = rows.flatMap((r) => r.blocks.map((b) => b.hour));
  const start = Math.floor(Math.min(WORKDAY.start, ...hours));
  const end = Math.min(24, Math.max(WORKDAY.end, ...hours.map((h) => Math.floor(h) + 1)));
  return { start, end };
}

// Left edge and width (in % of the line) of a block, kept inside the line.
export function blockBox(hour, span) {
  const length = span.end - span.start;
  const width = (SLOT_HOURS / length) * 100;
  const left = Math.min(((hour - span.start) / length) * 100, 100 - width);
  return { left: Math.max(0, left), width };
}

// Where the "now" line sits (fraction 0–1 of the line), or null outside the span.
export function nowPosition(span, now = new Date()) {
  const hour = hourOf(now);
  if (hour < span.start || hour > span.end) return null;
  return (hour - span.start) / (span.end - span.start);
}
