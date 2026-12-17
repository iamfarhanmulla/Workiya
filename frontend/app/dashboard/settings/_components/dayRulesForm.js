// Settings -> Daily reports & attendance: API data <-> the form, defaults and checks.

// The defaults from the SPEC (a company without its own row uses these).
export const DEFAULT_RULES = Object.freeze({
  weekOff: [0],
  lateAfter: "10:30",
  fullDayMinutes: 420,
  halfDayMinutes: 240,
  autoCloseAt: "23:59",
  sendWithinDays: 2,
  editAfterSend: true,
  finishYesterdayFirst: true,
  locationRequired: true,
  farVisitMeters: 500,
  kmAuto: true,
  reviewer: "DIRECT_MANAGER",
});

export const COUNTS_AS = Object.freeze([
  { value: "PRESENT", label: "Present" },
  { value: "LEAVE", label: "Leave" },
  { value: "HOLIDAY", label: "Holiday" },
]);

// Monday first, as in the design; value is the API's weekday (0 = Sunday).
export const WEEKDAYS = Object.freeze([
  { value: 1, short: "M", label: "Monday" },
  { value: 2, short: "T", label: "Tuesday" },
  { value: 3, short: "W", label: "Wednesday" },
  { value: 4, short: "T", label: "Thursday" },
  { value: 5, short: "F", label: "Friday" },
  { value: 6, short: "S", label: "Saturday" },
  { value: 0, short: "S", label: "Sunday" },
]);

// Leave and holiday day types are sent when started: they never need location or visits.
export const AWAY_FIELDS = Object.freeze(["visitsExpected", "locationNeeded"]);
export const isAwayType = (row) => Boolean(row?.countsAs) && row.countsAs !== "PRESENT";

// A day type row with a change applied; switching it to leave / holiday turns location and
// visits off.
export function withDayTypeChange(row, patch) {
  const next = { ...row, ...patch };
  if (!isAwayType(next)) return next;
  return { ...next, visitsExpected: false, locationNeeded: false };
}

const hours = (minutes) => String(Math.round((minutes / 60) * 100) / 100);
const time = (value) => String(value || "").slice(0, 5);

let tmpKey = 0;
export const newKey = () => {
  tmpKey += 1;
  return `new-${tmpKey}`;
};

// Rules -> form fields (numbers the person types are kept as text while editing).
export function rulesToForm(rules) {
  const r = { ...DEFAULT_RULES, ...rules };
  return {
    ...r,
    lateAfter: time(r.lateAfter),
    autoCloseAt: time(r.autoCloseAt),
    fullDayHours: hours(r.fullDayMinutes),
    halfDayHours: hours(r.halfDayMinutes),
    sendWithinDays: String(r.sendWithinDays),
    farVisitMeters: String(r.farVisitMeters),
  };
}

// GET /day-rules -> the form.
export function toForm(data = {}) {
  return {
    rules: rulesToForm(data.rules),
    dayTypes: (data.dayTypes || []).map((d) => ({ ...d, key: String(d.id) })),
    travelModes: (data.travelModes || []).map((m) => ({ ...m, key: String(m.id) })),
  };
}

// The form -> PUT /day-rules body.
export function toBody(form) {
  const {
    fullDayHours, halfDayHours, ...r
  } = form.rules;
  return {
    rules: {
      ...r,
      fullDayMinutes: Math.round(Number(fullDayHours) * 60),
      halfDayMinutes: Math.round(Number(halfDayHours) * 60),
      sendWithinDays: Number(r.sendWithinDays),
      farVisitMeters: Number(r.farVisitMeters),
    },
    dayTypes: form.dayTypes.map(({ key, ...d }, i) => ({
      ...withDayTypeChange(d, {}), name: d.name.trim(), sortOrder: i,
    })),
    travelModes: form.travelModes.map(({ key, ...m }, i) => ({
      ...m, name: m.name.trim(), sortOrder: i,
    })),
  };
}

const positive = (v) => v !== "" && Number.isFinite(Number(v)) && Number(v) > 0;

// The first problem with the form, or "" when it can be saved.
export function checkForm(form) {
  const r = form.rules;
  if (!positive(r.fullDayHours) || !positive(r.halfDayHours)) {
    return "Enter full and half day hours.";
  }
  if (Number(r.halfDayHours) >= Number(r.fullDayHours)) {
    return "A half day must be shorter than a full day.";
  }
  if ((r.weekOff || []).length >= WEEKDAYS.length) {
    return "Keep at least one working day in the week (not every day can be a week off).";
  }
  if (!positive(r.sendWithinDays)) return "Send within must be at least 1 day.";
  if (!positive(r.farVisitMeters)) return "Enter the far visit distance in metres.";
  if (!r.lateAfter || !r.autoCloseAt) return "Enter the late start and auto close times.";
  if (form.dayTypes.some((d) => !d.name.trim())) return "Every day type needs a name.";
  const names = form.dayTypes.map((d) => d.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) return "Two day types have the same name.";
  if (form.travelModes.length === 0) return "Keep at least one travel mode.";
  return "";
}

// A new custom day type row.
export function blankDayType() {
  return {
    key: newKey(),
    code: null,
    name: "",
    icon: "event_note",
    countsAs: "PRESENT",
    visitsExpected: false,
    locationNeeded: true,
    shownToReps: true,
  };
}
