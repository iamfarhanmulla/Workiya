import { MARK_META } from "@/lib/workDays";

const SHOWN = ["P", "HALF", "L", "HOL", "A"];

// What the calendar's letters and the late dot mean.
export default function MarkLegend() {
  return (
    <ul className="wk-rd-legend" aria-label="Legend">
      {SHOWN.map((code) => (
        <li key={code}>
          <span
            className={`wk-rd-legend-mark wk-rd-cal-day--${MARK_META[code].tone}`}
            aria-hidden="true"
          >
            {MARK_META[code].short}
          </span>
          {MARK_META[code].label}
        </li>
      ))}
      <li>
        <i className="wk-rd-late wk-rd-late--inline" aria-hidden="true" />
        Late start
      </li>
    </ul>
  );
}
