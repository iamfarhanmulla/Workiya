// Attendance is worked out from work days, never punched. Pure helpers: the mark of one date,
// the dates of a month and the totals of a row.
const { dayOfWeek, monthDates, localMinutes } = require("./dayClock");
const { isLate, workedMinutes } = require("./dayStatus");
const { COUNTS_AS, SENT_STATUSES, DAY_STATUSES } = require("../constants/dayRules");

const MARKS = Object.freeze({
  PRESENT: "P",
  HALF: "HALF",
  LEAVE: "L",
  HOLIDAY: "HOL",
  ABSENT: "A",
  WEEK_OFF: "WO",
  TODAY: "TODAY",
});

function isWeekOff(date, rules) {
  return (rules.weekOff || []).includes(dayOfWeek(date));
}

// Mark of a present-type day: worked enough for a full day, half a day, or not.
function presentMark(day, rules) {
  if (!SENT_STATUSES.includes(day.status)) return MARKS.ABSENT;
  const worked = workedMinutes(day) ?? 0;
  if (worked >= rules.fullDayMinutes) return MARKS.PRESENT;
  if (worked >= rules.halfDayMinutes) return MARKS.HALF;
  return MARKS.ABSENT;
}

function markOfDay(day, date, ctx) {
  if (day.countsAs === COUNTS_AS.LEAVE) return MARKS.LEAVE;
  if (day.countsAs === COUNTS_AS.HOLIDAY) return MARKS.HOLIDAY;
  if (day.status === DAY_STATUSES.IN_PROGRESS && date === ctx.today) return MARKS.TODAY;
  return presentMark(day, ctx.rules);
}

function markLetter(date, day, ctx) {
  if (date > ctx.today) return null;
  if (day) return markOfDay(day, date, ctx);
  // Before the company started daily reports or before the person joined: nothing to show.
  if (ctx.countsFrom && date < ctx.countsFrom) return null;
  if (isWeekOff(date, ctx.rules)) return MARKS.WEEK_OFF;
  // Today without a day yet: not decided until the day is over.
  return date === ctx.today ? null : MARKS.ABSENT;
}

// day: the person's work day of that date (dayStatus shape plus id and dayTypeName) or null.
// ctx: { today, rules, timeZone, countsFrom? } (countsFrom: the first date a missing day
// counts, see countsFrom()). Returns the Mark shape of the API.
function markFor(date, day, ctx) {
  const mark = markLetter(date, day, ctx);
  if (!day) {
    return {
      date,
      mark,
      late: false,
      dayId: null,
      startedAt: null,
      endedAt: null,
      workedMinutes: null,
      dayType: null,
      status: null,
    };
  }
  return {
    date,
    mark,
    late: isLate(day, ctx.rules, ctx.timeZone),
    dayId: day.id,
    startedAt: day.startedAt ? new Date(day.startedAt).toISOString() : null,
    endedAt: day.endedAt ? new Date(day.endedAt).toISOString() : null,
    workedMinutes: workedMinutes(day),
    dayType: day.dayTypeName ?? null,
    status: day.status,
  };
}

// The first date a person's missing day counts as absent: the later of the company's first
// work day (none yet: today, so nothing before today counts) and the person's join date.
function countsFrom(trackingStart, joinedOn, today) {
  const start = trackingStart || today;
  return joinedOn && joinedOn > start ? joinedOn : start;
}

// The columns of a month: { date, dow, weekOff, future, today }.
function monthColumns(month, ctx) {
  return monthDates(month).map((date) => ({
    date,
    dow: dayOfWeek(date),
    weekOff: isWeekOff(date, ctx.rules),
    future: date > ctx.today,
    today: date === ctx.today,
  }));
}

function totalsOf(marks) {
  const count = (letter) => marks.filter((m) => m.mark === letter).length;
  return {
    present: count(MARKS.PRESENT),
    half: count(MARKS.HALF),
    leave: count(MARKS.LEAVE),
    absent: count(MARKS.ABSENT),
    late: marks.filter((m) => m.late).length,
  };
}

// Minutes after local midnight the day started (for "late at" texts), or null.
function startMinutes(day, timeZone) {
  return day && day.startedAt ? localMinutes(day.startedAt, timeZone) : null;
}

module.exports = {
  MARKS, isWeekOff, markFor, monthColumns, totalsOf, startMinutes, countsFrom,
};
