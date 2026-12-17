import { MARK_META } from "@/lib/workDays";

const SHOWN = ["P", "HALF", "L", "HOL", "WO", "A"];

// What each badge means, plus the late dot; how to use the grid on the right.
export default function AttendanceLegend() {
  return (
    <div className="wk-att-legend">
      <ul aria-label="Legend">
        {SHOWN.map((key) => {
          const meta = MARK_META[key];
          return (
            <li key={key}>
              <span className={`wk-att-mark wk-att-mark--${meta.tone}`} aria-hidden="true">
                {meta.short}
              </span>
              {meta.label}
            </li>
          );
        })}
        <li>
          <span className="wk-att-mark wk-att-mark--success" aria-hidden="true">
            P
            <span className="wk-att-late" />
          </span>
          Late start
        </li>
      </ul>
      <span className="wk-muted">Hover a day to see its times · click to open the report</span>
    </div>
  );
}
