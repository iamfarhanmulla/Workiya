import Icon from "@/components/Icon";

// "Day checks": the warnings as rows (tourModel dayChecks), each dated one with Open.
// onOpen(date) opens that day; null makes the list read only. reviewer: who sees the list.
export default function DayChecks({ checks = [], onOpen = null, reviewer }) {
  return (
    <div className="wk-tp-sec">
      <h3 className="wk-tp-sec-h">
        Day checks
        <span className="wk-count">{checks.length}</span>
      </h3>
      {checks.length === 0 ? (
        <p className="wk-muted">Nothing to check.</p>
      ) : (
        <ul className="wk-tp-issues">
          {checks.map((c) => (
            <li key={c.key} className="wk-tp-issue">
              <span
                className={`wk-tile wk-tile--sm wk-tile--${c.key === "empty" ? "gr" : "or"}`}
                aria-hidden="true"
              >
                <Icon name={c.icon} />
              </span>
              <div className="wk-tp-issue-main">
                <b>{c.title}</b>
                {c.sub && <small>{c.sub}</small>}
              </div>
              {onOpen && c.date && (
                <button
                  type="button"
                  className="wk-btn wk-btn--ghost wk-btn--xs"
                  aria-label={`Open ${c.title}`}
                  onClick={() => onOpen(c.date)}
                >
                  Open
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="wk-tp-foot">
        {`Warnings never stop you sending. ${reviewer || "Your reviewer"} sees the same list.`}
      </p>
    </div>
  );
}
