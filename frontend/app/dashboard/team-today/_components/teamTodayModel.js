// Team today: what each row status means, the filter chips and the KPI tiles.
import { fmtTime, mapLink } from "@/lib/workDays";

// Row status -> pill label, tone and icon. NON_FIELD shows the day type name instead.
export const ROW_STATUS = Object.freeze({
  NOT_STARTED: { label: "Not started", tone: "danger" },
  STARTED_NO_VISITS: { label: "Started, no visits", tone: "warning" },
  ON_FIELD: { label: "On the field", tone: "info" },
  NON_FIELD: { label: "Other work", tone: "neutral" },
  LEAVE: { label: "Leave", tone: "neutral" },
  HOLIDAY: { label: "Holiday", tone: "neutral" },
  DAY_ENDED: { label: "Day ended", tone: "accent" },
  REPORT_SENT: { label: "Report sent", tone: "success" },
});

// Filter chips, in order: key, label and the row statuses each one keeps (or, for "Away from
// plan", a test on the row: the last visit is outside today's approved monthly plan).
export const CHIPS = Object.freeze([
  { key: "ALL", label: "All", statuses: null },
  { key: "ON_FIELD", label: "On the field", statuses: ["ON_FIELD"] },
  { key: "NO_VISITS", label: "Started, no visits yet", statuses: ["STARTED_NO_VISITS"] },
  { key: "NOT_STARTED", label: "Not started", statuses: ["NOT_STARTED"] },
  { key: "AWAY", label: "Away from plan", match: (r) => r.planMatch === "AWAY" },
  { key: "NON_FIELD", label: "Other work", statuses: ["NON_FIELD"] },
  { key: "ENDED", label: "Day ended", statuses: ["DAY_ENDED", "REPORT_SENT"] },
  { key: "OFF", label: "Leave & holiday", statuses: ["LEAVE", "HOLIDAY"] },
]);

const chipOf = (key) => CHIPS.find((c) => c.key === key) || CHIPS[0];

// Whether a row belongs under a chip.
function inChip(chip, row) {
  if (chip.match) return chip.match(row);
  return !chip.statuses || chip.statuses.includes(row.status);
}

// The chips to show: "Away from plan" only for a company with monthly plans.
export const chipsFor = (plans) => CHIPS.filter((c) => plans || c.key !== "AWAY");

// { ALL: n, ON_FIELD: n, ... } for the chip counts. kpis: the API's numbers; "Away from plan"
// uses its awayFromPlan count when it sends one.
export function chipCounts(rows, kpis = {}) {
  const counts = Object.fromEntries(
    CHIPS.map((c) => [c.key, rows.filter((r) => inChip(c, r)).length]),
  );
  if (Number.isFinite(kpis?.awayFromPlan)) counts.AWAY = kpis.awayFromPlan;
  return counts;
}

// Distinct designations in the rows, sorted, for the designation filter.
export function designationsOf(rows) {
  const names = rows.map((r) => r.user?.designation).filter(Boolean);
  return [...new Set(names)].sort((a, b) => a.localeCompare(b));
}

// The words a search can match: name, HQ and the places of the day.
function haystack(row) {
  return [
    row.user?.name, row.user?.branch, row.start?.address, row.lastActivity?.place?.address,
    row.lastActivity?.text, ...(row.plannedAreas || []),
  ].filter(Boolean).join(" ").toLowerCase();
}

// filters: { chip, search, designation } -> the rows that match, order kept.
export function filterRows(rows, { chip = "ALL", search = "", designation = "" }) {
  const picked = chipOf(chip);
  const words = search.trim().toLowerCase();
  return rows.filter((r) => inChip(picked, r)
    && (!designation || r.user?.designation === designation)
    && (!words || haystack(r).includes(words)));
}

// The place to open on a map for a row: the last activity's place, else the start.
export function rowMapLink(row) {
  return mapLink(row.lastActivity?.place) || mapLink(row.start);
}

// The Planned area cell of a row: { areas: "Kalyan, Thane" | null, clients: n | null, match }.
// null when the person has no approved plan for the day.
export function plannedArea(row) {
  const areas = (row.plannedAreas || []).join(", ") || null;
  const clients = row.plannedClients ?? null;
  if (!areas && clients === null) return null;
  return { areas, clients, match: row.planMatch || null };
}

// "12:20 pm · visit · Om Medical" from the last activity, or "—".
export function lastActivityText(activity) {
  if (!activity) return "—";
  const place = activity.place?.address;
  return [fmtTime(activity.at), activity.text, place].filter(Boolean).join(" · ");
}

const perPerson = (done, people) => (people > 0 ? (done / people).toFixed(1) : null);

// The five KPI tiles from the API's kpis (only numbers it sent). plural: "Daily reports".
export function kpiTiles(k, plural = "Daily reports") {
  const avg = perPerson(k.visitsDone, k.started);
  return [
    {
      key: "started",
      icon: "play_circle",
      label: "Day started",
      value: k.started,
      total: k.team,
      note: `${k.onTime} on time · ${k.late} late`,
    },
    {
      key: "notStarted",
      icon: "schedule",
      label: "Not started yet",
      value: k.notStarted,
      tone: k.notStarted > 0 ? "warning" : undefined,
      note: k.onLeave ? `plus ${k.onLeave} on leave` : "nobody on leave",
    },
    {
      key: "visits",
      icon: "how_to_reg",
      label: "Visits done",
      value: k.visitsDone,
      note: [avg && `${avg} per person`, `plan ${k.planned}`,
        k.awayFromPlan > 0 && `${k.awayFromPlan} away from plan`].filter(Boolean).join(" · "),
    },
    {
      key: "joint",
      icon: "group",
      label: "Joint working",
      value: k.jointWorking?.length || 0,
      note: k.jointWorking?.length ? k.jointWorking.join(", ") : "nobody working together",
    },
    {
      key: "sent",
      icon: "assignment_turned_in",
      label: `${plural} sent`,
      value: k.reportsSent,
      note: `${k.onField} still on the field`,
    },
  ];
}
