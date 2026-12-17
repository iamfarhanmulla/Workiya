import Icon from "@/components/Icon";
import { FLAG_META } from "@/lib/workDays";

// The day's flags as sentences to check (nothing when there are none).
export default function ThingsToCheck({ flags = [] }) {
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
          const meta = FLAG_META[f.code] || { icon: "flag", label: f.code };
          return (
            <li key={`${f.code}-${f.text}`}>
              <span className={`wk-day-flag wk-day-flag--${f.code}`} aria-hidden="true">
                <Icon name={meta.icon} size={15} />
              </span>
              <span>
                <span className="wk-sr">{`${meta.label}: `}</span>
                {f.text || meta.label}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
