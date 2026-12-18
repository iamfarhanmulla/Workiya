import Icon from "@/components/Icon";
import { FLAG_META, flagLabel } from "@/lib/workDays";
import { firstName } from "@/lib/tourPrograms";

// The person's reason for visits outside the approved plan, under the OFF_PLAN flag.
function OffPlanReason({ name, reason }) {
  if (!reason) return null;
  return (
    <div className="wk-tpr-reason">
      <b>{`${firstName(name || "") || "Their"}'s reason: `}</b>
      {`"${reason}"`}
    </div>
  );
}

// The day's flags as sentences to check (nothing when there are none). day: the WorkDay (its
// off-plan reason and person); t: the company's words for flag names.
export default function ThingsToCheck({ flags = [], day = {}, t }) {
  if (!flags.length) return null;
  const title = flags.length === 1 ? "1 thing to check" : `${flags.length} things to check`;
  return (
    <section className="wk-card wk-dr-check" aria-labelledby="dr-check-title">
      <div className="wk-card-hd">
        <h2 className="wk-card-title" id="dr-check-title">
          <Icon name="flag" />
          {title}
        </h2>
      </div>
      <ul className="wk-dr-check-list">
        {flags.map((f) => {
          const meta = FLAG_META[f.code] || { icon: "flag" };
          const label = flagLabel(f.code, t);
          return (
            <li key={`${f.code}-${f.text}`}>
              <span className={`wk-day-flag wk-day-flag--${f.code}`} aria-hidden="true">
                <Icon name={meta.icon} size={15} />
              </span>
              <span className="wk-tpr-grow">
                <span className="wk-sr">{`${label}: `}</span>
                {f.text || label}
                {f.code === "OFF_PLAN" && (
                  <OffPlanReason name={day.user?.name} reason={day.offPlanReason} />
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
