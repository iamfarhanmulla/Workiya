"use client";

import PersonCell from "@/components/PersonCell";
import { personSub } from "@/components/days/dayFormat";
import { fmtDay } from "@/lib/workDays";
import MarkCell from "./MarkCell";
import { markByDate, weekdayLetter } from "./attendanceModel";

const TOTALS = [
  { key: "present", short: "P", long: "Present" },
  { key: "half", short: "½", long: "Half days" },
  { key: "leave", short: "L", long: "Leave" },
  { key: "absent", short: "A", long: "Absent" },
  { key: "late", short: "Late", long: "Late starts" },
];

function DateHead({ d }) {
  const cls = `wk-att-day${d.today ? " is-today" : ""}${d.weekOff ? " is-off" : ""}`;
  return (
    <th scope="col" className={cls}>
      <span aria-hidden="true">
        {Number(d.date.slice(8))}
        <small>{weekdayLetter(d.dow)}</small>
      </span>
      <span className="wk-sr">{fmtDay(d.date, true)}</span>
    </th>
  );
}

const totalClass = (key, n) => `wk-att-total${key === "absent" && n ? " is-bad" : ""}`;

function GridRow({ row, dates }) {
  const byDate = markByDate(row);
  return (
    <tr>
      <th scope="row" className="wk-att-person">
        <PersonCell name={row.user.name} sub={personSub(row.user)} />
      </th>
      {dates.map((d) => (
        <MarkCell key={d.date} mark={byDate[d.date]} person={row.user.name} today={d.today} />
      ))}
      {TOTALS.map(({ key }, i) => (
        <td key={key} className={`${totalClass(key, row.totals[key])} wk-att-end-${i}`}>
          {row.totals[key] ?? 0}
        </td>
      ))}
    </tr>
  );
}

// People down the side, the month's days across (every day column the same width); scrolls
// sideways inside its card with the names fixed on the left and the totals on the right.
export default function AttendanceGrid({ rows, dates }) {
  return (
    <div className="wk-att-scroll">
      <table className="wk-table wk-day-table wk-att-grid">
        <thead>
          <tr>
            <th scope="col" className="wk-att-person">Person</th>
            {dates.map((d) => <DateHead key={d.date} d={d} />)}
            {TOTALS.map(({ key, short, long }, i) => (
              <th key={key} scope="col" className={`wk-att-total wk-att-end-${i}`} title={long}>
                <span aria-hidden="true">{short}</span>
                <span className="wk-sr">{long}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => <GridRow key={row.user.id} row={row} dates={dates} />)}
        </tbody>
      </table>
    </div>
  );
}
