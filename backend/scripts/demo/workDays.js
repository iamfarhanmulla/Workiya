const { addDays, daysBetween, WEEKS_BACK } = require("./visits");
const { dayKm } = require("../../src/services/dayKm");

// Builds the demo daily reports (work days) of one company for the same dates as the demo
// visits (8 weeks back to today, Monday to Saturday): field days started about 9:00-10:30
// local (always before the day's first visit) and ended 18:00-19:30 (after the last), a few
// late starts, two leave days, mostly approved, the last two days waiting for review, one
// sent back and one closed automatically. Km is worked out from the day's visit points
// (straight line). Pure and seeded by the caller's dice.

const START = [540, 625];
const LATE_START = [635, 700];
const END = [1080, 1170];
const AUTO_CLOSE = 1439;
const RECENT_DAYS = 2;
const SENT_BACK_NOTE = "Please add the areas you covered and check the km.";
// Start and end points sit about 1.3 km from the first visit.
const HOME_OFFSET = 0.012;

function workDates(today) {
  const dates = [];
  for (let date = addDays(today, -WEEKS_BACK * 7); date <= today; date = addDays(date, 1)) {
    if (new Date(`${date}T00:00:00Z`).getUTCDay() !== 0) dates.push(date);
  }
  return dates;
}

// The work date closest to `daysAgo` days before today.
function dateNear(dates, today, daysAgo) {
  const target = addDays(today, -daysAgo);
  return dates.filter((d) => d < today)
    .reduce((best, d) => (Math.abs(daysBetween(d, target)) < Math.abs(daysBetween(best, target))
      ? d : best));
}

// Check-in points of the day's completed visits in time order (at: the slot; out: when the
// visit ended).
function visitPoints(plan, rep, date) {
  return plan.visits
    .filter((v) => v.repKey === rep.key && v.date === date && v.status === "Completed")
    .sort((a, b) => a.slot - b.slot)
    .map((v) => ({
      at: v.slot,
      out: v.slot + (v.minutes ?? 0),
      latitude: plan.clients[v.clientKey].latitude,
      longitude: plan.clients[v.clientKey].longitude,
    }));
}

function homeOf(plan, rep, points) {
  const anchor = points[0] || plan.clients.find((c) => c.repKey === rep.key);
  if (!anchor) return null;
  return {
    latitude: Number((anchor.latitude + HOME_OFFSET).toFixed(7)),
    longitude: anchor.longitude,
  };
}

// Started before the first visit of the day.
function startMinute(dice, rep, points) {
  const late = dice.chance(rep.profile === "weak" ? 0.2 : 0.07);
  const start = dice.int(...(late ? LATE_START : START));
  return points.length > 0 ? Math.min(start, points[0].at - dice.int(10, 20)) : start;
}

// Ended after the last visit of the day.
function endMinute(dice, points) {
  const end = dice.int(...END);
  const lastOut = Math.max(0, ...points.map((p) => p.out));
  return Math.min(END[1], Math.max(end, lastOut + dice.int(10, 30)));
}

// Status, review and sending of a past field day.
function reviewOf(dice, daysAgo, endMinutes) {
  const sentNextMorning = daysAgo > RECENT_DAYS && dice.chance(0.05);
  const sentMinutes = sentNextMorning ? 1440 + dice.int(540, 600) : endMinutes + dice.int(1, 20);
  if (daysAgo <= RECENT_DAYS) return { status: "SUBMITTED", sentMinutes, reviewMinutes: null };
  return { status: "APPROVED", sentMinutes, reviewMinutes: dice.int(12, 30) * 60 };
}

function fieldDay(dice, ctx, rep, date) {
  const points = visitPoints(ctx.plan, rep, date);
  const home = homeOf(ctx.plan, rep, points);
  const today = date === ctx.today;
  const startMinutes = startMinute(dice, rep, points);
  if (today && startMinutes > ctx.nowMinutes) return null;
  const endMinutes = today ? null : endMinute(dice, points);
  const kmAuto = dayKm(home, points, today ? null : home);
  const base = {
    repKey: rep.key,
    date,
    type: "FIELD",
    startMinutes,
    endMinutes,
    start: home,
    end: today ? null : home,
    autoClosed: false,
    kmAuto,
    kmReported: kmAuto !== null && dice.chance(0.1) ? kmAuto + dice.int(2, 6) : null,
    companionKey: dice.chance(0.06) && rep.managerKey ? rep.managerKey : null,
    reviewNote: null,
    leaveReason: null,
  };
  if (today) {
    return {
      ...base, status: "IN_PROGRESS", sentMinutes: null, reviewMinutes: null,
    };
  }
  return { ...base, ...reviewOf(dice, daysBetween(date, ctx.today), endMinutes) };
}

function leaveDay(rep, date) {
  return {
    repKey: rep.key,
    date,
    type: "LEAVE",
    status: "APPROVED",
    startMinutes: 540,
    endMinutes: 540,
    start: null,
    end: null,
    autoClosed: false,
    kmAuto: null,
    kmReported: null,
    companionKey: null,
    sentMinutes: 540,
    reviewMinutes: 600,
    reviewNote: null,
    leaveReason: "Personal work",
  };
}

// One sent back (strongest rep, 3 days ago) and one closed automatically (weakest rep, the
// last working day), changed in place.
function markSpecialDays(days, dates, ctx) {
  const find = (rep, date) => days.find((d) => d.repKey === rep.key && d.date === date);
  const sentBack = find(ctx.plan.reps[0], dateNear(dates, ctx.today, 3));
  if (sentBack && sentBack.type === "FIELD") {
    Object.assign(sentBack, { status: "SENT_BACK", reviewNote: SENT_BACK_NOTE });
  }
  const weak = ctx.plan.reps[ctx.plan.reps.length - 1];
  const closed = find(weak, dateNear(dates, ctx.today, 1));
  if (closed && closed.type === "FIELD") {
    Object.assign(closed, {
      status: "AUTO_CLOSED",
      autoClosed: true,
      endMinutes: AUTO_CLOSE,
      end: null,
      kmAuto: dayKm(closed.start, visitPoints(ctx.plan, weak, closed.date), null),
      kmReported: null,
      sentMinutes: null,
      reviewMinutes: null,
    });
  }
}

// The two demo leave days: the first rep about 10 days ago, the second about 20 days ago.
// Returns Map(repKey -> date); the visits of those days are not done (visits.js).
function leaveDates(reps, today) {
  const dates = workDates(today);
  const leaves = new Map();
  if (reps[0]) leaves.set(reps[0].key, dateNear(dates, today, 10));
  if (reps[1]) leaves.set(reps[1].key, dateNear(dates, today, 20));
  return leaves;
}

// ctx: { today: "YYYY-MM-DD", nowMinutes, leaves? (leaveDates) }; plan: { reps, clients,
// visits }.
function buildWorkDays(dice, ctx, plan) {
  const dates = workDates(ctx.today);
  const state = { ...ctx, plan };
  const leaves = ctx.leaves ?? leaveDates(plan.reps, ctx.today);
  const days = plan.reps.flatMap((rep) => dates.map((date) => (leaves.get(rep.key) === date
    ? leaveDay(rep, date) : fieldDay(dice, state, rep, date))).filter(Boolean));
  markSpecialDays(days, dates, state);
  return days;
}

module.exports = {
  buildWorkDays, workDates, leaveDates, SENT_BACK_NOTE,
};
