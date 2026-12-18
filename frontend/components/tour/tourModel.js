// Pure helpers the tour program screens share: what clicking a day does, the KPI notes, the
// coverage "short" groups, the day checks and "<month> so far". Numbers only come from the
// program the API sent; nothing here invents one.
import {
  fmtDayList, fmtShortDate, monthShort, shiftMonth, warningMeta,
} from "@/lib/tourPrograms";

const isField = (day) => Boolean(day?.dayType?.visitsExpected);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const hasDone = (day) => day?.done !== null && day?.done !== undefined;

// What clicking a day opens: "edit" (plan it), "change" (ask for a change to an approved
// day), "view" (read it) or null (nothing: week off, or an empty day that cannot be planned).
export function dayMode(program, day) {
  if (!program || !day || day.weekOff) return null;
  const future = !day.past && !day.today;
  if (program.status === "APPROVED") {
    if (program.canEditApprovedFreely && future) return "edit";
    if (program.canRequestChange && future) return "change";
  } else if (program.canEdit && !day.past) {
    return "edit";
  }
  return day.planned || day.comments?.length ? "view" : null;
}

// The next date (dir 1) or previous date (dir -1) of the month that opens something.
export function stepDate(program, date, dir) {
  const days = program?.days || [];
  const index = days.findIndex((d) => d.date === date);
  for (let i = index + dir; i >= 0 && i < days.length; i += dir) {
    if (dayMode(program, days[i])) return days[i].date;
  }
  return null;
}

// The first day that can be planned and is still empty, else the first plannable day.
export function firstOpenDay(program) {
  const days = (program?.days || []).filter((d) => {
    const mode = dayMode(program, d);
    return mode === "edit" || mode === "change";
  });
  return (days.find((d) => !d.planned) || days[0])?.date || null;
}

// "28 and 29 Jan still empty" / "every working day has a plan" for the Days planned tile.
export function emptyDaysNote(program) {
  const empty = (program?.days || []).filter((d) => !d.weekOff && !d.planned).map((d) => d.date);
  if (!empty.length) return "every working day has a plan";
  if (empty.length > 3) return `${empty.length} days still empty`;
  const list = fmtDayList(empty);
  return `${list.replace(/, (\d+)( \w+)?$/, " and $1$2")} still empty`;
}

// "plus meeting, training, office" from the other (not field, not holiday) day types planned.
export function otherTypesNote(days = []) {
  const names = [];
  days.forEach((d) => {
    const type = d.dayType;
    if (!d.planned || !type || type.visitsExpected || type.countsAs === "HOLIDAY") return;
    const name = type.name.toLowerCase();
    if (!names.includes(name)) names.push(name);
  });
  return names.length ? `plus ${names.join(", ")}` : null;
}

// "about 10 per field day · Dec: 198".
export function visitsNote(totals, month) {
  const notes = [];
  if (totals?.fieldDays) {
    notes.push(`about ${Math.round(totals.plannedVisits / totals.fieldDays)} per field day`);
  }
  if (totals?.lastMonthVisits !== null && totals?.lastMonthVisits !== undefined && month) {
    notes.push(`${monthShort(shiftMonth(month, -1))}: ${totals.lastMonthVisits}`);
  }
  return notes.join(" · ") || null;
}

// Clients short of their visits: one row per client already planned at least once, and the
// clients not planned at all grouped by client type and category.
export function shortGroups(short = []) {
  const rows = [];
  const groups = new Map();
  short.forEach((s) => {
    if (s.planned > 0) {
      rows.push({ kind: "one", key: `one-${s.account.id}`, item: s });
      return;
    }
    const key = `${s.account.typeName || ""}|${s.account.category || ""}`;
    if (!groups.has(key)) {
      const group = { kind: "group", key: `group-${key}`, items: [] };
      groups.set(key, group);
      rows.push(group);
    }
    groups.get(key).items.push(s);
  });
  return rows.map((r) => (r.kind === "group" && r.items.length === 1
    ? { kind: "one", key: `one-${r.items[0].account.id}`, item: r.items[0] }
    : r));
}

// Every warning once: the program's list plus each day's (the API may send them on both).
export function allWarnings(program) {
  const seen = new Set();
  const out = [];
  const add = (w) => {
    const key = `${w.code}|${w.date || ""}|${w.accountId || ""}|${w.text}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(w);
  };
  (program?.warnings || []).forEach(add);
  (program?.days || []).forEach((d) => (d.warnings || []).forEach(add));
  return out;
}

function dayTitle(warning, day) {
  const date = fmtShortDate(warning.date);
  if (!day) return date;
  if (["DAY_TOO_MANY", "DAY_TOO_FEW"].includes(warning.code)) {
    return `${date} · ${day.visits} visits`;
  }
  if (["DAY_TOO_MANY_AREAS", "AREAS_FAR"].includes(warning.code) && day.areas?.length) {
    return `${date} · ${day.areas.length} areas`;
  }
  return date;
}

// The "Day checks" rows: dated warnings (empty days merged into one row), then month-wide
// ones. Clients planned short are left out (the short list shows them).
export function dayChecks(program) {
  const byDate = new Map((program?.days || []).map((d) => [d.date, d]));
  const warnings = allWarnings(program).filter((w) => w.code !== "TOP_CATEGORY_SHORT");
  const empty = warnings.filter((w) => w.code === "DAY_NOT_PLANNED" && w.date).map((w) => w.date);
  const rows = warnings.filter((w) => w.date && w.code !== "DAY_NOT_PLANNED").map((w) => ({
    key: `${w.code}-${w.date}`,
    icon: warningMeta(w.code).icon,
    title: dayTitle(w, byDate.get(w.date)),
    sub: w.text,
    date: w.date,
  }));
  if (empty.length) {
    rows.push({
      key: "empty",
      icon: "event_busy",
      title: empty.length > 3 ? `${empty.length} days` : fmtDayList(empty),
      sub: "Not planned yet",
      date: [...empty].sort()[0],
    });
  }
  warnings.filter((w) => !w.date).forEach((w) => rows.push({
    key: `${w.code}-month`, icon: warningMeta(w.code).icon, title: w.text, sub: null, date: null,
  }));
  return rows;
}

// Past days of an approved plan with their visits done: { planned, done, from, to } or null.
export function monthSoFar(program) {
  const days = (program?.days || []).filter((d) => d.past && hasDone(d) && isField(d));
  if (!days.length) return null;
  return {
    planned: days.reduce((sum, d) => sum + d.visits, 0),
    done: days.reduce((sum, d) => sum + d.done, 0),
    from: days[0].date,
    to: days[days.length - 1].date,
  };
}

// Number of day comments across the month.
export const commentCount = (program) => (program?.days || [])
  .reduce((sum, d) => sum + (d.comments?.length || 0), 0);

// Screen-reader name of a calendar day: "Thu 28 Jan, Field work, Jayanagar, 9 clients, ...".
export function dayLabel(day) {
  const bits = [fmtShortDate(day.date)];
  if (day.today) bits.push("today");
  if (day.weekOff) return [...bits, "week off"].join(", ");
  if (!day.planned) bits.push("not planned");
  else bits.push(day.dayType?.name);
  if (day.areas?.length) bits.push(day.areas.map((a) => a.name).join(", "));
  if (isField(day)) {
    const done = `${day.done} of ${day.visits} visits done`;
    bits.push(hasDone(day) ? done : plural(day.visits, "client"));
  }
  if (day.joint || day.teamJoint?.length) bits.push("joint working");
  const comments = day.comments?.length || 0;
  if (comments) bits.push(comments > 1 ? `${comments} comments` : "1 comment");
  if (day.warnings?.length) bits.push(`${day.warnings.length} to check`);
  if (day.changeRequest?.status === "PENDING") bits.push("change waiting");
  return bits.filter(Boolean).join(", ");
}
