import { MARK_META, fmtDay } from "@/lib/workDays";
import { calendarWeeks, cellLabel } from "./attendanceModel";

const DAYS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function Cell({
  cell, mark, selected, onSelect,
}) {
  const code = mark?.mark || (cell.weekOff ? "WO" : null);
  const meta = code ? MARK_META[code] : null;
  const cls = [
    "wk-rd-cal-day",
    meta ? `wk-rd-cal-day--${meta.tone}` : "",
    cell.future ? "is-future" : "",
    selected ? "is-selected" : "",
  ].filter(Boolean).join(" ");
  return (
    <button
      type="button"
      className={cls}
      aria-label={cellLabel(cell, mark, fmtDay)}
      aria-pressed={selected}
      onClick={() => onSelect(cell.date)}
    >
      <span>{Number(cell.date.slice(8))}</span>
      <small aria-hidden="true">{cell.today ? "today" : (meta?.short || "")}</small>
      {mark?.late && <i className="wk-rd-late" aria-hidden="true" />}
    </button>
  );
}

// The month as a calendar: each day's mark (P, ½, L, H, A), a dot for a late start; picking a
// day shows its detail below.
export default function AttendanceCalendar({
  dates, marks, selected, onSelect,
}) {
  const byDate = Object.fromEntries((marks || []).map((m) => [m.date, m]));
  return (
    <table className="wk-rd-cal">
      <thead>
        <tr>
          {DAYS.map((d, i) => (
            <th key={DAY_NAMES[i]} scope="col" abbr={DAY_NAMES[i]}>{d}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {calendarWeeks(dates).map((week) => (
          <tr key={week.find(Boolean).date}>
            {week.map((cell, i) => (

              <td key={cell ? cell.date : `pad-${i}`}>
                {cell && (
                  <Cell
                    cell={cell}
                    mark={byDate[cell.date]}
                    selected={selected === cell.date}
                    onSelect={onSelect}
                  />
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
