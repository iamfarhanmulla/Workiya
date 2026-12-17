// Dates and times for daily reports, in a company's own time zone. Dates are "YYYY-MM-DD"
// strings (calendar days, no time zone); instants are Date objects or ISO strings (UTC).

const DAY_MS = 86400000;
const formatters = new Map();

function formatterFor(timeZone) {
  if (!formatters.has(timeZone)) {
    formatters.set(timeZone, new Intl.DateTimeFormat("en-CA", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }));
  }
  return formatters.get(timeZone);
}

function localParts(instant, timeZone) {
  const parts = formatterFor(timeZone).formatToParts(new Date(instant));
  return Object.fromEntries(parts.map((p) => [p.type, p.value]));
}

// The calendar date of an instant in the time zone, or null.
function localDate(instant, timeZone) {
  if (instant === null || instant === undefined) return null;
  const p = localParts(instant, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

// Minutes after local midnight of an instant in the time zone, or null.
function localMinutes(instant, timeZone) {
  if (instant === null || instant === undefined) return null;
  const p = localParts(instant, timeZone);
  return Number(p.hour) * 60 + Number(p.minute);
}

// "HH:MM" or "HH:MM:SS" -> minutes after midnight.
function timeToMinutes(text) {
  const [hours, minutes] = String(text).split(":").map(Number);
  return hours * 60 + minutes;
}

// "HH:MM:SS" (PostgreSQL time) -> "HH:MM".
function shortTime(text) {
  return String(text).slice(0, 5);
}

function addDays(date, days) {
  const next = new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS);
  return next.toISOString().slice(0, 10);
}

// Whole days from `from` to `to` (negative when `to` is earlier).
function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

// 0 = Sunday ... 6 = Saturday.
function dayOfWeek(date) {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

// Every date of a month "YYYY-MM".
function monthDates(month) {
  const first = `${month}-01`;
  const dates = [];
  for (let date = first; date.slice(0, 7) === month; date = addDays(date, 1)) {
    dates.push(date);
  }
  return dates;
}

// Minutes between two instants (null when either is missing).
function minutesBetween(from, to) {
  if (!from || !to) return null;
  return Math.max(0, Math.round((new Date(to) - new Date(from)) / 60000));
}

module.exports = {
  localDate,
  localMinutes,
  timeToMinutes,
  shortTime,
  addDays,
  daysBetween,
  dayOfWeek,
  monthDates,
  minutesBetween,
};
