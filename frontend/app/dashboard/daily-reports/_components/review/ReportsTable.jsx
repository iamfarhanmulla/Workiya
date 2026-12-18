"use client";

import Link from "next/link";
import PersonCell from "@/components/PersonCell";
import { FlagIcons } from "@/components/days/DayBits";
import { personSub, sentLabel } from "@/components/days/dayFormat";
import { fmtDay, fmtMinutes } from "@/lib/workDays";
import { reportHref } from "@/components/days/reportNav";
import { travelText, visitsText } from "./reportsQuery";

function CheckCell({ day, selection }) {
  return (
    <td className="col-check">
      <label className="wk-check" htmlFor={`dr-pick-${day.id}`}>
        <input
          id={`dr-pick-${day.id}`}
          type="checkbox"
          checked={selection.ids.includes(day.id)}
          onChange={() => selection.toggle(day.id)}
        />
        <span className="wk-sr">{`Select ${day.user.name}, ${fmtDay(day.date)}`}</span>
      </label>
    </td>
  );
}

function ReportRow({
  day, selection, onOpen, checkable, t,
}) {
  const picked = checkable && selection.ids.includes(day.id);
  return (
    <tr className={picked ? "is-selected" : undefined}>
      {checkable && <CheckCell day={day} selection={selection} />}
      <td>{fmtDay(day.date)}</td>
      <td><PersonCell name={day.user.name} sub={personSub(day.user)} /></td>
      <td>{day.dayType?.name || "—"}</td>
      <td>{fmtMinutes(day.workedMinutes)}</td>
      <td>{visitsText(day)}</td>
      <td>{travelText(day)}</td>
      <td><FlagIcons flags={day.flags} t={t} /></td>
      <td className="wk-muted">{sentLabel(day.submittedAt)}</td>
      <td className="col-actions">
        <Link
          href={reportHref(day.id)}
          className="wk-btn wk-btn--secondary wk-btn--sm"
          onClick={onOpen}
        >
          {day.canReview ? "Review" : "Open"}
          <span className="wk-sr">{` ${day.user.name}, ${fmtDay(day.date)}`}</span>
        </Link>
      </td>
    </tr>
  );
}

function AllCheck({ items, selection }) {
  const all = items.length > 0 && items.every((d) => selection.ids.includes(d.id));
  return (
    <th scope="col" className="col-check">
      <label className="wk-check" htmlFor="dr-pick-all">
        <input
          id="dr-pick-all"
          type="checkbox"
          checked={all}
          onChange={() => selection.setAll(!all)}
        />
        <span className="wk-sr">Select all on this page</span>
      </label>
    </th>
  );
}

// One page of reports. checkable: the "To review" tab, where rows can be approved together.
// onOpen: remembers the list order before a report opens (previous / next there).
// t: the company's words (flag names).
export default function ReportsTable({
  items, selection, checkable, onOpen, t,
}) {
  return (
    <div className="wk-table-wrap">
      <table className="wk-table wk-day-table">
        <thead>
          <tr>
            {checkable && <AllCheck items={items} selection={selection} />}
            {["Date", "Person", "Day type", "Worked", "Visits", "Travel", "Flags", "Sent"]
              .map((h) => <th key={h} scope="col">{h}</th>)}
            <th scope="col" className="col-actions"><span className="wk-sr">Open</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((day) => (
            <ReportRow
              key={day.id}
              day={day}
              selection={selection}
              checkable={checkable}
              onOpen={onOpen}
              t={t}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
