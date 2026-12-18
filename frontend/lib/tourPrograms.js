// Tour programs (monthly plans): API calls plus the labels, icons and date helpers the
// planner, the reviewer list and the review page share. Each API call returns the response's
// data. A Super Admin names the company: query for GET / DELETE, body for POST / PUT.
import { api } from "@/lib/apiClient";

const unwrap = (res) => res.data.data;
const withCompany = (params = {}, companyId = null) => (
  companyId ? { ...params, companyId } : params
);
const monthParams = (month) => (month ? { month } : {});

// Planner: the signed-in person's own program (month 'YYYY-MM'; none = the API's default).
export const getMyTourProgram = async (month) => unwrap(
  await api.get("/tour-programs/mine", { params: monthParams(month) }),
);
export const getMyTourClients = async (month) => unwrap(
  await api.get("/tour-programs/mine/clients", { params: monthParams(month) }),
);
export const saveTourDay = async (date, body) => unwrap(
  await api.put(`/tour-programs/mine/days/${date}`, body),
);
export const clearTourDay = async (date) => unwrap(
  await api.delete(`/tour-programs/mine/days/${date}`),
);
export const copyLastMonth = async (month) => unwrap(
  await api.post("/tour-programs/mine/copy-last", { month }),
);
export const autoFillMonth = async (month) => unwrap(
  await api.post("/tour-programs/mine/auto-fill", { month }),
);
export const sendTourProgram = async (month) => unwrap(
  await api.post("/tour-programs/mine/send", { month }),
);
export const withdrawTourProgram = async (month) => unwrap(
  await api.post("/tour-programs/mine/withdraw", { month }),
);
export const requestTourChange = async (body) => unwrap(
  await api.post("/tour-programs/mine/change-requests", body),
);
export const cancelTourChange = async (id) => unwrap(
  await api.delete(`/tour-programs/change-requests/${id}`),
);

// Review page (reviewers in scope, and the owner reading their own).
export const getTourProgram = async (id, companyId = null) => unwrap(
  await api.get(`/tour-programs/${id}`, { params: withCompany({}, companyId) }),
);
export const reviewTourProgram = async (id, body, companyId = null) => unwrap(
  await api.post(`/tour-programs/${id}/review`, withCompany(body, companyId)),
);
export const addTourComment = async (id, body, companyId = null) => unwrap(
  await api.post(`/tour-programs/${id}/comments`, withCompany(body, companyId)),
);
export const deleteTourComment = async (commentId, companyId = null) => unwrap(
  await api.delete(`/tour-programs/comments/${commentId}`, {
    params: withCompany({}, companyId),
  }),
);

// Status of a program. tone matches DayBits pillClass (info | warning | success | danger |
// neutral); pill is the ready-made class for places that do not use pillClass.
export const TOUR_STATUS = Object.freeze({
  NOT_STARTED: {
    label: "Not started", tone: "neutral", pill: "wk-pill wk-pill--neutral", icon: "event_busy",
  },
  DRAFT: {
    label: "Draft", tone: "neutral", pill: "wk-pill wk-pill--neutral", icon: "edit_document",
  },
  SUBMITTED: {
    label: "Waiting for review",
    tone: "warning",
    pill: "wk-pill wk-pill--warn",
    icon: "hourglass_top",
  },
  APPROVED: {
    label: "Approved", tone: "success", pill: "wk-pill wk-pill--ok", icon: "check_circle",
  },
  SENT_BACK: {
    label: "Sent back", tone: "danger", pill: "wk-pill wk-pill--bad", icon: "undo",
  },
});

// Status of a change request after approval.
export const CHANGE_STATUS = Object.freeze({
  PENDING: { label: "Waiting", tone: "warning", pill: "wk-pill wk-pill--warn" },
  APPROVED: { label: "Approved", tone: "success", pill: "wk-pill wk-pill--ok" },
  DECLINED: { label: "Declined", tone: "danger", pill: "wk-pill wk-pill--bad" },
  CANCELLED: { label: "Cancelled", tone: "neutral", pill: "wk-pill wk-pill--neutral" },
});

// What each warning code means: its icon and a short label (the API sends the sentence).
export const WARNING_META = Object.freeze({
  DAY_TOO_MANY: { icon: "warning", label: "Too many visits on a day" },
  DAY_TOO_FEW: { icon: "warning", label: "Too few visits for a field day" },
  DAY_TOO_MANY_AREAS: { icon: "map", label: "Too many areas on a day" },
  AREAS_FAR: { icon: "route", label: "Areas far apart on a day" },
  DAY_NOT_PLANNED: { icon: "event_busy", label: "Day not planned yet" },
  FEW_FIELD_DAYS: { icon: "event_note", label: "Few field days" },
  LOW_COVERAGE: { icon: "donut_large", label: "Low coverage" },
  TOP_CATEGORY_SHORT: { icon: "person_alert", label: "Important client planned short" },
});

export const warningMeta = (code) => WARNING_META[code] || { icon: "flag", label: code };

// Why a change is asked for, in the order the select shows them.
export const REASONS = Object.freeze([
  { code: "CLIENT_AVAILABILITY", text: "Client available only that day" },
  { code: "MEETING", text: "Meeting or training called" },
  { code: "LEAVE", text: "Leave" },
  { code: "ROUTE_CHANGE", text: "Area or route change" },
  { code: "OTHER", text: "Other" },
]);
export const REASON_TEXT = Object.freeze(
  Object.fromEntries(REASONS.map((r) => [r.code, r.text])),
);

// The company's words for a tour program; falls back while the terminology key is missing
// (t() then returns the key itself).
function word(t, key, fallback) {
  const value = typeof t === "function" ? t(key) : null;
  return value && value !== key ? value : fallback;
}
export function tourWords(t) {
  return {
    singular: word(t, "tourProgram.singular", "Monthly plan"),
    plural: word(t, "tourProgram.plural", "Monthly plans"),
  };
}

// The calendar colour of a day type: built-in codes first, then what a custom type counts as.
const TONE_BY_CODE = {
  FIELD: "field",
  MEETING: "meeting",
  TRAINING: "training",
  OFFICE: "office",
  LEAVE: "leave",
  HOLIDAY: "holiday",
};
export function dayTone(dayType) {
  if (!dayType) return "empty";
  if (TONE_BY_CODE[dayType.code]) return TONE_BY_CODE[dayType.code];
  if (dayType.visitsExpected) return "field";
  if (dayType.countsAs === "LEAVE") return "leave";
  if (dayType.countsAs === "HOLIDAY") return "holiday";
  return "office";
}

// ---- Dates. Every date is the company's date as 'YYYY-MM-DD', so no time zone shifts. ----
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov",
  "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August",
  "September", "October", "November", "December"];
const pad = (n) => String(n).padStart(2, "0");

const parts = (date) => date.split("-").map(Number);
const toUtc = (date) => {
  const [y, m, d] = parts(date);
  return new Date(Date.UTC(y, m - 1, d));
};
const fromUtc = (dt) => (
  `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`
);

// 'YYYY-MM-DD' -> 0 (Sunday) .. 6 (Saturday).
export const weekday = (date) => toUtc(date).getUTCDay();

// The date `n` days after (or before) a date.
export function addDays(date, n) {
  const dt = toUtc(date);
  dt.setUTCDate(dt.getUTCDate() + n);
  return fromUtc(dt);
}

// "Thu 28 Jan 2027".
export function fmtLongDate(date) {
  if (!date) return "—";
  const [y, m, d] = parts(date);
  return `${DOW[weekday(date)]} ${d} ${MONTHS[m - 1]} ${y}`;
}

// "Thu 28 Jan" (no year).
export function fmtShortDate(date) {
  if (!date) return "—";
  const [, m, d] = parts(date);
  return `${DOW[weekday(date)]} ${d} ${MONTHS[m - 1]}`;
}

// "Thu" for a date.
export const fmtWeekday = (date) => DOW[weekday(date)];

// ['2027-01-11', '2027-01-21'] -> "11, 21 Jan"; dates of several months -> "30 Jan, 2 Feb".
export function fmtDayList(dates = []) {
  if (!dates.length) return "";
  const sorted = [...dates].sort();
  const months = new Set(sorted.map((d) => d.slice(0, 7)));
  if (months.size === 1) {
    const [, m] = parts(sorted[0]);
    return `${sorted.map((d) => parts(d)[2]).join(", ")} ${MONTHS[m - 1]}`;
  }
  return sorted.map((d) => `${parts(d)[2]} ${MONTHS[parts(d)[1] - 1]}`).join(", ");
}

// '2027-01' -> "January 2027"; with short = true -> "January".
export function monthLabel(month, short = false) {
  if (!month) return "";
  const [y, m] = parts(month);
  return short ? MONTHS_LONG[m - 1] : `${MONTHS_LONG[m - 1]} ${y}`;
}

// '2027-01' -> "Jan".
export const monthShort = (month) => (month ? MONTHS[parts(month)[1] - 1] : "");

// The month `n` months after (or before) a month.
export function shiftMonth(month, n) {
  const [y, m] = parts(month);
  const dt = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}`;
}

// 'YYYY-MM' of a Date in the browser's local time.
export function currentMonth(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
}

// The calendar rows of a month, Monday to Sunday: [['2026-12-28', ... '2027-01-03'], ...].
// Dates outside the month fill the first and last rows (check with inMonth()).
export function monthWeeks(month) {
  const first = `${month}-01`;
  const start = addDays(first, -((weekday(first) + 6) % 7));
  const next = `${shiftMonth(month, 1)}-01`;
  const weeks = [];
  for (let day = start; day < next; day = addDays(day, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(day, i)));
  }
  return weeks;
}

export const inMonth = (date, month) => date.slice(0, 7) === month;

// Which occurrence of its weekday a date is in its month: 1st Monday -> 1, 5th -> 5.
export const weekOfMonth = (date) => Math.ceil(parts(date)[2] / 7);

// First name, for sentences such as "Note for Kiran".
export const firstName = (name = "") => name.split(" ")[0];
