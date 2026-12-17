// Team attendance: KPI tiles, the cell texts and the CSV of the month grid.
import {
  MARK_META, fmtDay, fmtMinutes, fmtTime,
} from "@/lib/workDays";

const LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

export const weekdayLetter = (dow) => LETTERS[dow] ?? "";

// A row's marks keyed by date.
export function markByDate(row) {
  return Object.fromEntries((row.marks || []).map((m) => [m.date, m]));
}

// The four KPI tiles from the API's kpis.
export function kpiTiles(k) {
  return [
    {
      key: "present",
      icon: "how_to_reg",
      label: "Present today",
      value: k.presentToday,
      total: k.teamSize,
      note: `${k.onLeaveToday} on leave · ${k.notStartedToday} not started`,
    },
    {
      key: "pct",
      icon: "percent",
      label: "Attendance this month",
      value: k.attendancePct == null ? "—" : `${Math.round(k.attendancePct)}%`,
      note: `working days so far: ${k.workingDaysSoFar}`,
    },
    {
      key: "late",
      icon: "schedule",
      label: "Late starts",
      value: k.lateStarts,
      tone: k.lateStarts > 0 ? "warning" : undefined,
      note: `${k.latePeople} ${k.latePeople === 1 ? "person" : "people"}`,
    },
    {
      key: "noReport",
      icon: "assignment_add",
      label: "Days with no report",
      value: k.daysNoReport,
      tone: k.daysNoReport > 0 ? "warning" : undefined,
      note: "counted as absent until sent",
    },
  ];
}

// The words for one cell: "Present · late start", for screen readers and the title.
export function markLabel(mark) {
  const meta = MARK_META[mark?.mark];
  if (!meta) return "No mark";
  return mark.late ? `${meta.label} · late start` : meta.label;
}

// Hover text: date, mark, day type, times and hours worked (only what the API sent).
export function cellTitle(mark) {
  const times = mark.startedAt ? `${fmtTime(mark.startedAt)} – ${fmtTime(mark.endedAt)}` : null;
  const worked = mark.workedMinutes == null ? null : `worked ${fmtMinutes(mark.workedMinutes)}`;
  return [fmtDay(mark.date, true), markLabel(mark), mark.dayType, times, worked]
    .filter(Boolean).join(" · ");
}

const CSV_MARK = {
  P: "P", HALF: "HALF", L: "L", HOL: "HOL", A: "A", WO: "WO", TODAY: "TODAY",
};

// Person, designation, HQ, one column per date (mark, "*" for a late start), totals.
export function attendanceCsvColumns(dates) {
  return [
    { label: "Person", value: (r) => r.user?.name },
    { label: "Designation", value: (r) => r.user?.designation },
    { label: "HQ", value: (r) => r.user?.branch },
    ...dates.map((d) => ({
      label: d.date,
      value: (r) => {
        const m = markByDate(r)[d.date];
        return m?.mark ? `${CSV_MARK[m.mark] || m.mark}${m.late ? "*" : ""}` : "";
      },
    })),
    { label: "Present", value: (r) => r.totals?.present },
    { label: "Half day", value: (r) => r.totals?.half },
    { label: "Leave", value: (r) => r.totals?.leave },
    { label: "Absent", value: (r) => r.totals?.absent },
    { label: "Late", value: (r) => r.totals?.late },
  ];
}
