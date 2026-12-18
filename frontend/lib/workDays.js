// Daily reports (work days) and attendance: API calls plus the labels, icons and formatters
// both the rep's screens and the manager's screens share. Each API call returns the
// response's data. Super Admin passes companyId (picked in the company picker).
import { api } from "@/lib/apiClient";

const unwrap = (res) => res.data.data;
const withCompany = (params = {}, companyId = null) => (
  companyId ? { ...params, companyId } : params
);

// Rep: own day
export const getToday = async () => unwrap(await api.get("/days/today"));
export const getCompanions = async () => unwrap(await api.get("/days/companions"));
export const startDay = async (body) => unwrap(await api.post("/days/start", body));
export const endDay = async (id, body) => unwrap(await api.post(`/days/${id}/end`, body));
export const updateDay = async (id, body) => unwrap(await api.patch(`/days/${id}`, body));
export const getMyDays = async (params) => unwrap(await api.get("/days/mine", { params }));

// Shared
export const getDay = async (id, companyId) => unwrap(
  await api.get(`/days/${id}`, { params: withCompany({}, companyId) }),
);

// Manager / admin
export const listDays = async (params, companyId) => unwrap(
  await api.get("/days", { params: withCompany(params, companyId) }),
);
// On these writes a Super Admin names the company in the body (the API reads it there).
const withCompanyBody = (body, companyId) => (companyId ? { ...body, companyId } : body);
export const reviewDay = async (id, body, companyId = null) => unwrap(
  await api.post(`/days/${id}/review`, withCompanyBody(body, companyId)),
);
export const approveDays = async (ids, companyId = null) => unwrap(
  await api.post("/days/approve", withCompanyBody({ ids }, companyId)),
);
export const unlockDay = async (id, companyId = null) => unwrap(companyId
  ? await api.post(`/days/${id}/unlock`, { companyId })
  : await api.post(`/days/${id}/unlock`));
export const getTeamToday = async (params, companyId) => unwrap(
  await api.get("/days/team-today", { params: withCompany(params, companyId) }),
);

// Attendance
export const getAttendance = async (params, companyId) => unwrap(
  await api.get("/attendance", { params: withCompany(params, companyId) }),
);
export const getMyAttendance = async (month) => unwrap(
  await api.get("/attendance/mine", { params: { month } }),
);

// Rules (Settings)
export const getDayRules = async (companyId) => unwrap(
  await api.get("/day-rules", { params: withCompany({}, companyId) }),
);
export const saveDayRules = async (body, companyId) => unwrap(
  await api.put("/day-rules", body, { params: withCompany({}, companyId) }),
);

export const DAY_STATUS = Object.freeze({
  IN_PROGRESS: { label: "In progress", tone: "info", icon: "hourglass_top" },
  AUTO_CLOSED: { label: "Not sent", tone: "warning", icon: "timer_off" },
  SUBMITTED: { label: "Waiting for review", tone: "warning", icon: "hourglass_top" },
  APPROVED: { label: "Approved", tone: "success", icon: "check_circle" },
  SENT_BACK: { label: "Sent back", tone: "danger", icon: "undo" },
});

// What each flag means, for the flag icons and the legend. A flag with termKey names a word the
// company can rename (see flagLabel).
export const FLAG_META = Object.freeze({
  FAR_VISIT: { icon: "location_off", label: "A visit far from the client's saved location" },
  PLAN_MISSED: { icon: "event_busy", label: "Planned visit not done" },
  OFF_PLAN: {
    icon: "route-off", label: "Not in the monthly plan", termKey: "tourProgram.singular",
  },
  KM_EDITED: { icon: "route", label: "Km changed by hand" },
  LATE: { icon: "schedule", label: "Started late or sent late" },
  AUTO_CLOSED: { icon: "timer_off", label: "Day closed automatically" },
});

// A flag's meaning in the company's words: OFF_PLAN reads "Not in tour program" when the
// company calls its monthly plan a tour program. t: useTerminology's t (optional).
export function flagLabel(code, t) {
  const meta = FLAG_META[code];
  if (!meta) return code;
  const word = meta.termKey && typeof t === "function" ? t(meta.termKey) : null;
  if (!word || word === meta.termKey) return meta.label;
  return `Not in ${word === word.toUpperCase() ? word : word.toLowerCase()}`;
}

// Attendance marks: the short code in a cell, its long label and its badge tone.
export const MARK_META = Object.freeze({
  P: { short: "P", label: "Present", tone: "success" },
  HALF: { short: "½", label: "Half day", tone: "warning" },
  L: { short: "L", label: "Leave", tone: "info" },
  HOL: { short: "H", label: "Holiday", tone: "neutral" },
  A: { short: "A", label: "Absent / no report", tone: "danger" },
  WO: { short: "–", label: "Week off", tone: "muted" },
  TODAY: { short: "", label: "Today", tone: "today" },
});

// Icons for travel modes by name; companies can add their own, which get the route icon.
const TRAVEL_ICONS = [
  [/bike|scooter|two/i, "directions_bike"],
  [/car|taxi|cab/i, "directions_car"],
  [/bus|public|train|metro/i, "directions_bus"],
  [/walk|foot/i, "directions_walk"],
];

export function travelIcon(name = "") {
  const hit = TRAVEL_ICONS.find(([re]) => re.test(name));
  return hit ? hit[1] : "route";
}

// 568 -> "9h 28m"; 45 -> "45m"; null -> "—".
export function fmtMinutes(minutes) {
  if (minutes === null || minutes === undefined) return "—";
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}

// ISO time -> "9:12 am" in the viewer's locale (Indian English).
export function fmtTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })
    .toLowerCase();
}

// 42.6 -> "42.6 km"; null -> "—".
export function fmtKm(km) {
  if (km === null || km === undefined) return "—";
  return `${Number(km).toFixed(1)} km`;
}

// 'YYYY-MM-DD' -> "16 Dec" (no time zone shift: the date is already the company's date).
export function fmtDay(date, withWeekday = false) {
  if (!date) return "—";
  const [y, m, d] = date.split("-").map(Number);
  const options = { day: "numeric", month: "short", timeZone: "UTC" };
  if (withWeekday) options.weekday = "short";
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", options);
}

// Google Maps link for a saved place, or null when there is no location.
export function mapLink(place) {
  if (!place || place.latitude === null || place.latitude === undefined) return null;
  return `https://www.google.com/maps?q=${place.latitude},${place.longitude}`;
}

// 'YYYY-MM' for a Date (local), used as the month filter.
export function monthKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}
