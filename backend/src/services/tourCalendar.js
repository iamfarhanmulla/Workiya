// Date maths of monthly plans. Dates are plain "YYYY-MM-DD" strings in the company's time zone
// and months "YYYY-MM", so everything here is UTC-only and pure.
const { PLANNABLE_MONTHS_AHEAD } = require("../constants/tourRules");

const DAY_MS = 86400000;

function fromIso(date) {
  return new Date(`${date}T00:00:00.000Z`);
}

function toIso(date) {
  return date.toISOString().slice(0, 10);
}

function monthOf(date) {
  return date.slice(0, 7);
}

function addMonths(month, count) {
  const [year, mon] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, mon - 1 + count, 1));
  return toIso(date).slice(0, 7);
}

function firstOf(month) {
  return `${month}-01`;
}

function lastOf(month) {
  const [year, mon] = month.split("-").map(Number);
  return toIso(new Date(Date.UTC(year, mon, 0)));
}

function dowOf(date) {
  return fromIso(date).getUTCDay();
}

// Whole days from a to b (b - a).
function daysBetween(a, b) {
  return Math.round((fromIso(b) - fromIso(a)) / DAY_MS);
}

// 1 for the first Monday (or any weekday) of the month, 2 for the second ...
function weekOfMonth(date) {
  return Math.ceil(Number(date.slice(8, 10)) / 7);
}

// The date in `month` with the same weekday and week of month as `date`, or null (a fifth
// week with no match).
function sameWeekdayIn(month, date) {
  const dow = dowOf(date);
  const week = weekOfMonth(date);
  const firstDow = dowOf(firstOf(month));
  const day = 1 + ((dow - firstDow + 7) % 7) + (week - 1) * 7;
  const candidate = `${month}-${String(day).padStart(2, "0")}`;
  return day <= Number(lastOf(month).slice(8, 10)) ? candidate : null;
}

// Every date of the month: { date, dow, weekOff, past, today }.
function monthDates(month, { today, weekOff }) {
  const offs = new Set((weekOff || []).map(Number));
  const end = lastOf(month);
  const dates = [];
  for (let d = fromIso(firstOf(month)); toIso(d) <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const date = toIso(d);
    const dow = d.getUTCDay();
    dates.push({
      date, dow, weekOff: offs.has(dow), past: date < today, today: date === today,
    });
  }
  return dates;
}

// Last day to send the plan of `month`: sendByDay of the month before.
function deadlineOf(month, sendByDay) {
  return `${addMonths(month, -1)}-${String(sendByDay).padStart(2, "0")}`;
}

// 'CLOSED' (a past month), 'OPEN' (this month or the next two) or 'TOO_FAR'.
function monthState(month, today) {
  const current = monthOf(today);
  if (month < current) return "CLOSED";
  if (month > addMonths(current, PLANNABLE_MONTHS_AHEAD)) return "TOO_FAR";
  return "OPEN";
}

module.exports = {
  monthOf,
  addMonths,
  firstOf,
  lastOf,
  dowOf,
  daysBetween,
  weekOfMonth,
  sameWeekdayIn,
  monthDates,
  deadlineOf,
  monthState,
};
