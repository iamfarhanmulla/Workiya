const { workingDays, spreadVisits } = require("../../src/services/planDates");
const { VISIT_NOTES } = require("./names");

// Builds the demo visits of one company: the visit plan of every month from 8 weeks ago to a
// week ahead (all of this month, so coverage has a full plan), spread like "Generate plan"
// does. Past visits are completed or missed by each rep's completion rate; today's are a mix
// that matches the time the script runs; later ones are pending. Completed visits get a
// report: mostly approved, recent ones often waiting for review, a few sent back.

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

// Gives every rep their TODAY_COUNT visits today by pulling in their next visits of this
// month (not on a Sunday, the day off).
function fillToday(visits, reps, today, neglectedKey) {
  if (new Date(`${today}T00:00:00Z`).getUTCDay() === 0) return;
  reps.forEach((rep) => {
    const mine = visits.filter((v) => v.repKey === rep.key);
    const busy = new Set(mine.filter((v) => v.date === today).map((v) => v.clientKey));
    mine.filter((v) => v.date > today && v.month === today.slice(0, 7))
      .sort((a, b) => a.date.localeCompare(b.date))
      .forEach((visit) => {
        if (busy.size >= TODAY_COUNT[rep.profile] || busy.has(visit.clientKey)) return;
        if (visit.clientKey === neglectedKey) return;
        busy.add(visit.clientKey);
        Object.assign(visit, { date: today });
      });
  });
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
  const neglected = visit.clientKey === ctx.neglectedKey && visit.month === today.slice(0, 7);
  if (visit.date > today) return "Pending";
  if (visit.date < today) {
    return !neglected && dice.chance(rep.completion) ? "Completed" : "Missed";
  }
  const status = todayStatus(visit.slot, ctx.nowMinutes, {
    neglected, firstDone: !ctx.todayDone.has(rep.key), weak: rep.profile === "weak",
  });
  if (visit.slot + VISIT_MINUTES <= ctx.nowMinutes) ctx.todayDone.add(rep.key);
  return status;
}

function withSlots(dice, visits, today, reps) {
  const offset = new Map(reps.map((rep, i) => [rep.key, (i * REP_OFFSET) % 75]));
  const sorted = [...visits].sort((a, b) => a.date.localeCompare(b.date)
    || a.repKey.localeCompare(b.repKey) || a.clientKey - b.clientKey);
  const todayCount = new Map();
  return sorted.map((visit) => {
    if (visit.date !== today) return { ...visit, slot: dice.pick(SLOTS) };
    const index = todayCount.get(visit.repKey) ?? 0;
    todayCount.set(visit.repKey, index + 1);
    return { ...visit, slot: SLOTS[index % SLOTS.length] + offset.get(visit.repKey) };
  });
}

// ctx: { industry, today: "YYYY-MM-DD", nowMinutes, neglectedKey }.
function buildVisits(dice, ctx, clients, reps) {
  const visits = plannedVisits(clients, reps, ctx.today);
  fillToday(visits, reps, ctx.today, ctx.neglectedKey);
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
  buildVisits, addDays, daysBetween, monthsBetween, SLOTS, VISIT_MINUTES, WEEKS_BACK, DAYS_AHEAD,
};
