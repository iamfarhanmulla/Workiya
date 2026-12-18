import Icon from "@/components/Icon";
import { fmtDayList, warningMeta } from "@/lib/tourPrograms";
import { allWarnings } from "@/components/tour/tourModel";

// The days a warning points at: its date, or the days its client is planned on.
function datesOf(warning, program) {
  if (warning.date) return [warning.date];
  if (!warning.accountId) return [];
  return program.days.filter((d) => d.clients?.some((c) => c.id === warning.accountId))
    .map((d) => d.date);
}

// "n things to check": every warning as a sentence, with Show day to point at the day(s)
// on the calendar. onShow(dates).
export default function ReviewChecks({ program, onShow }) {
  const warnings = allWarnings(program);
  if (!warnings.length) return null;
  const title = warnings.length === 1 ? "1 thing to check" : `${warnings.length} things to check`;
  return (
    <section className="wk-card wk-dr-check" aria-labelledby="tp-check-title">
      <div className="wk-card-hd">
        <h2 className="wk-card-title" id="tp-check-title">
          <Icon name="flag" />
          {title}
        </h2>
      </div>
      <ul className="wk-dr-check-list wk-tp-check-list">
        {warnings.map((w) => {
          const meta = warningMeta(w.code);
          const dates = datesOf(w, program);
          return (
            <li key={`${w.code}-${w.date || ""}-${w.accountId || ""}-${w.text}`}>
              <span className="wk-day-flag" aria-hidden="true">
                <Icon name={meta.icon} size={15} />
              </span>
              <span>
                <span className="wk-sr">{`${meta.label}: `}</span>
                {w.date && <b>{`${fmtDayList([w.date])}: `}</b>}
                {w.text}
              </span>
              {dates.length > 0 && (
                <button
                  type="button"
                  className="wk-btn wk-btn--ghost wk-btn--xs"
                  aria-label={`Show ${fmtDayList(dates)} on the calendar`}
                  onClick={() => onShow(dates)}
                >
                  {w.date ? "Show day" : "Show"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
