"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { DayStatusPill } from "@/components/days/DayBits";
import {
  fmtDay, fmtKm, fmtMinutes, fmtTime,
} from "@/lib/workDays";
import { lowerWord } from "@/app/dashboard/_components/day/dayCardModel";

const visitsText = (v) => {
  if (!v) return "—";
  return v.planned ? `${v.done} (${v.plannedDone} of ${v.planned} planned)` : String(v.done);
};

function Row({ day, onOpen }) {
  const href = `/dashboard/daily-reports/${day.id}`;
  const away = day.dayType?.countsAs !== "PRESENT";
  return (
    <tr className="wk-rd-row" onClick={() => onOpen(href)}>
      <td>
        <Link href={href} className="wk-lnk" onClick={(e) => e.stopPropagation()}>
          {fmtDay(day.date, true)}
        </Link>
      </td>
      <td>{day.dayType?.name || "—"}</td>
      <td>{away ? "—" : `${fmtTime(day.startedAt)} – ${fmtTime(day.endedAt)}`}</td>
      <td>{away ? "—" : fmtMinutes(day.workedMinutes)}</td>
      <td>{away ? "—" : visitsText(day.visits)}</td>
      <td>{away ? "—" : fmtKm(day.km)}</td>
      <td><DayStatusPill status={day.status} /></td>
    </tr>
  );
}

// One page of the person's own daily reports; a click (or the date link) opens the report.
export default function MyReportsTable({ items, labels }) {
  const router = useRouter();
  return (
    <div className="wk-table-wrap">
      <table className="wk-table wk-day-table">
        <caption className="wk-sr">{`My ${lowerWord(labels.plural)}`}</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Day</th>
            <th scope="col">Time</th>
            <th scope="col">Worked</th>
            <th scope="col">{labels.activities}</th>
            <th scope="col">Km</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {items.map((d) => <Row key={d.id} day={d} onOpen={router.push} />)}
        </tbody>
      </table>
    </div>
  );
}
