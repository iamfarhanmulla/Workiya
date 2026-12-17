const { workingDays, spreadVisits } = require("../../src/services/planDates");
const { VISIT_NOTES } = require("./names");

// Builds the demo visits of one company: the visit plan of every month from 8 weeks ago to a
// week ahead (all of this month, so coverage has a full plan), spread like "Generate plan"
// does (4-6 a working day per rep). Past visits are completed or missed by each rep's
// completion rate, with an unplanned extra visit on about one day in four and nothing done on
// a rep's leave day; today's are a mix that matches the time the script runs; later ones are
// pending. Completed visits get a report: mostly approved, recent ones often waiting for
// review, a few sent back.

const WEEKS_BACK = 8;
const DAYS_AHEAD = 7;
// Visits each kind of rep has today.
const TODAY_COUNT = { strong: 5, average: 4, weak: 4 };
// Visit start times (minutes after midnight, company time) and how long a visit takes. Each
// rep's day starts 20 minutes after the previous rep's, so someone is usually mid-visit.
const SLOTS = [600, 675, 750, 870, 945, 1020];
const REP_OFFSET = 20;
const VISIT_MINUTES = 35;
const RECENT_DAYS = 3;
// Visits of other days are spread from 11:00 to about 17:20, at most 80 minutes apart.
const DAY_FIRST_SLOT = 660;
const DAY_SPAN = 380;
const DAY_MAX_GAP = 80;
// Share of past rep-days with one unplanned (extra) visit.
const EXTRA_CHANCE = 0.25;

function addDays(iso, days) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function daysBetween(fromIso, toIso) {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`))
    / 86400000);
}

function monthsBetween(first, last) {
  const months = [];
  for (let day = `${first}-01`; day.slice(0, 7) <= last;) {
    months.push(day.slice(0, 7));
    const next = new Date(`${day}T00:00:00Z`);
    next.setUTCMonth(next.getUTCMonth() + 1);
    day = next.toISOString().slice(0, 10);
  }
  return months;
}

function plannedVisits(clients, reps, today) {
  const from = addDays(today, -WEEKS_BACK * 7);
  const until = addDays(today, DAYS_AHEAD);
  const thisMonth = today.slice(0, 7);
  const visits = [];
  monthsBetween(from.slice(0, 7), until.slice(0, 7)).forEach((month) => {
    const days = workingDays(month, "1970-01-01");
    reps.forEach((rep) => {
      const needs = clients.filter((c) => c.repKey === rep.key)
        .map((c) => ({ key: c.key, count: c.visitsPerMonth }));
      spreadVisits(days, needs).forEach((dates, clientKey) => dates
        .filter((date) => date >= from && (month === thisMonth || date <= until))
        .forEach((date) => visits.push({
          clientKey, repKey: rep.key, month, date,
        })));
    });
  });
  return visits;
}

const isSunday = (iso) => new Date(`${iso}T00:00:00Z`).getUTCDay() === 0;

function nextWorkDate(iso) {
  const next = addDays(iso, 1);
  return isSunday(next) ? addDays(next, 1) : next;
}

// Moves one of today's surplus visits to a later working day of this month (skipping `skip`
// working days first) where the rep does not already see that client.
function moveLater(visit, mine, today, skip) {
  let date = nextWorkDate(today);
  for (let i = 0; i < skip; i += 1) date = nextWorkDate(date);
  for (; date.slice(0, 7) === today.slice(0, 7); date = nextWorkDate(date)) {
    const day = date;
    if (!mine.some((v) => v !== visit && v.date === day && v.clientKey === visit.clientKey)) {
      Object.assign(visit, { date });
      return;
    }
  }
}

// Gives every rep exactly their TODAY_COUNT visits today (not on a Sunday, the day off): pulls
// in their next visits of this month, or moves the surplus to later days.
function fitToday(visits, reps, today, neglectedKey) {
  if (isSunday(today)) return;
  reps.forEach((rep) => {
    const want = TODAY_COUNT[rep.profile];
    const mine = visits.filter((v) => v.repKey === rep.key);
    const todays = mine.filter((v) => v.date === today).sort((a, b) => a.clientKey - b.clientKey);
    todays.slice(want).forEach((visit, i) => moveLater(visit, mine, today, i % 3));
    const busy = new Set(todays.slice(0, want).map((v) => v.clientKey));
    mine.filter((v) => v.date > today && v.month === today.slice(0, 7))
      .sort((a, b) => a.date.localeCompare(b.date))
      .forEach((visit) => {
        if (busy.size >= want || busy.has(visit.clientKey)) return;
        if (visit.clientKey === neglectedKey) return;
        busy.add(visit.clientKey);
        Object.assign(visit, { date: today });
      });
  });
}

// One unplanned (extra) visit on about one past rep-day in four: a client of the rep not
// planned that day, never the neglected client and never on the rep's leave day.
function addExtras(dice, visits, clients, ctx) {
  const planned = new Set(visits.map((v) => `${v.repKey}|${v.date}|${v.clientKey}`));
  const repDays = [...new Set(visits.filter((v) => v.date < ctx.today)
    .map((v) => `${v.repKey}|${v.date}`))].sort();
  const extras = repDays.flatMap((key) => {
    const [repKey, date] = key.split("|");
    if (ctx.leaves?.get(repKey) === date || !dice.chance(EXTRA_CHANCE)) return [];
    const choices = clients.filter((c) => c.repKey === repKey && c.key !== ctx.neglectedKey
      && !planned.has(`${repKey}|${date}|${c.key}`));
    if (choices.length === 0) return [];
    return [{
      clientKey: dice.pick(choices).key, repKey, month: date.slice(0, 7), date, extra: true,
    }];
  });
  return visits.concat(extras);
}

function todayStatus(slot, nowMinutes, { neglected, firstDone, weak }) {
  if (slot + VISIT_MINUTES <= nowMinutes) {
    return neglected || (weak && firstDone) ? "Missed" : "Completed";
  }
  if (slot <= nowMinutes) return neglected ? "Pending" : "InProgress";
  return "Pending";
}

function reviewFor(dice, visit, today, weak) {
  if (visit.date === today) return "Pending";
  const rejected = weak ? 0.12 : 0.05;
  if (daysBetween(visit.date, today) <= RECENT_DAYS) {
    return dice.weighted(["Pending", "Approved", "Rejected"], [0.5, 0.5 - rejected, rejected]);
  }
  return dice.weighted(["Approved", "Pending", "Rejected"], [0.9 - rejected, 0.06, rejected]);
}

// A report that was sent back re-opens the visit (InProgress); once its day is over the
// nightly missed-visits job has closed it as Missed.
function applyReview(dice, visit, today, weak) {
  const review = reviewFor(dice, visit, today, weak);
  if (review !== "Rejected") return { ...visit, review };
  const recent = daysBetween(visit.date, today) <= 1;
  return { ...visit, review, status: recent ? "InProgress" : "Missed" };
}

function statusOf(dice, visit, ctx) {
  const { rep, today } = ctx;
  if (visit.extra) return "Completed";
  const neglected = visit.clientKey === ctx.neglectedKey && visit.month === today.slice(0, 7);
  if (visit.date > today) return "Pending";
  if (visit.date < today && ctx.leaves?.get(rep.key) === visit.date) return "Missed";
  if (visit.date < today) {
    return !neglected && dice.chance(rep.completion) ? "Completed" : "Missed";
  }
  const status = todayStatus(visit.slot, ctx.nowMinutes, {
    neglected, firstDone: !ctx.todayDone.has(rep.key), weak: rep.profile === "weak",
  });
  if (visit.slot + VISIT_MINUTES <= ctx.nowMinutes) ctx.todayDone.add(rep.key);
  return status;
}

// Slot of the index-th of `count` visits of a day other than today, one after the other.
function daySlot(index, count) {
  const gap = count > 1 ? Math.min(DAY_MAX_GAP, Math.floor(DAY_SPAN / (count - 1))) : 0;
  return DAY_FIRST_SLOT + index * gap;
}

function withSlots(dice, visits, today, reps) {
  const offset = new Map(reps.map((rep, i) => [rep.key, (i * REP_OFFSET) % 75]));
  const sorted = [...visits].sort((a, b) => a.date.localeCompare(b.date)
    || a.repKey.localeCompare(b.repKey) || a.clientKey - b.clientKey);
  const dayKey = (v) => `${v.repKey}|${v.date}`;
  const perDay = new Map();
  sorted.forEach((v) => perDay.set(dayKey(v), (perDay.get(dayKey(v)) ?? 0) + 1));
  const seen = new Map();
  return sorted.map((visit) => {
    const index = seen.get(dayKey(visit)) ?? 0;
    seen.set(dayKey(visit), index + 1);
    if (visit.date !== today) {
      return { ...visit, slot: daySlot(index, perDay.get(dayKey(visit))) + dice.int(0, 5) };
    }
    return { ...visit, slot: SLOTS[index % SLOTS.length] + offset.get(visit.repKey) };
  });
}

// ctx: { industry, today: "YYYY-MM-DD", nowMinutes, neglectedKey, leaves?: Map(repKey ->
// leave date) }.
function buildVisits(dice, ctx, clients, reps) {
  const planned = plannedVisits(clients, reps, ctx.today);
  fitToday(planned, reps, ctx.today, ctx.neglectedKey);
  const visits = addExtras(dice, planned, clients, ctx);
  const notes = VISIT_NOTES[ctx.industry] ?? VISIT_NOTES.DEFAULT;
  const repByKey = new Map(reps.map((rep) => [rep.key, rep]));
  const state = { ...ctx, todayDone: new Set() };
  return withSlots(dice, visits, ctx.today, reps).map((visit) => {
    const rep = repByKey.get(visit.repKey);
    const status = statusOf(dice, visit, { ...state, rep });
    const done = {
      ...visit, status, review: null, minutes: VISIT_MINUTES + dice.int(-10, 15),
    };
    if (status !== "Completed") return done;
    return {
      ...applyReview(dice, done, ctx.today, rep.profile === "weak"),
      rating: dice.int(3, 5),
      note: dice.pick(notes),
      reviewHours: dice.int(14, 40),
    };
  });
}

module.exports = {
  buildVisits,
  addDays,
  daysBetween,
  monthsBetween,
  daySlot,
  SLOTS,
  VISIT_MINUTES,
  WEEKS_BACK,
  DAYS_AHEAD,
  TODAY_COUNT,
};
