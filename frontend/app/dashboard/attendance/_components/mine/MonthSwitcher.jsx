import Icon from "@/components/Icon";
import { monthKey } from "@/lib/workDays";
import { monthLabel, shiftMonth } from "./attendanceModel";

// Previous / next month around the month's name; no months after the current one.
export default function MonthSwitcher({ month, onChange }) {
  const atNow = month >= monthKey();
  return (
    <div className="wk-rd-month">
      <button
        type="button"
        className="wk-btn wk-btn--secondary wk-btn--icon"
        aria-label="Previous month"
        onClick={() => onChange(shiftMonth(month, -1))}
      >
        <Icon name="chevron_left" />
      </button>
      <h2 className="wk-rd-month-name" aria-live="polite">{monthLabel(month)}</h2>
      <button
        type="button"
        className="wk-btn wk-btn--secondary wk-btn--icon"
        aria-label="Next month"
        disabled={atNow}
        onClick={() => onChange(shiftMonth(month, 1))}
      >
        <Icon name="chevron_right" />
      </button>
    </div>
  );
}
