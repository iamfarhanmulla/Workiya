import Icon from "@/components/Icon";
import { sentLabel } from "@/components/days/dayFormat";
import { HISTORY, newestFirst } from "./detailModel";

// Everything that happened to the report, newest first (the API sends it oldest first).
export default function HistoryCard({ history = [] }) {
  if (!history.length) return null;
  return (
    <section className="wk-card" aria-labelledby="dr-history-title">
      <div className="wk-card-hd">
        <h2 className="wk-card-title" id="dr-history-title">History</h2>
      </div>
      <ol className="wk-dr-history">
        {newestFirst(history).map((h) => {
          const meta = HISTORY[h.event] || { label: h.event, icon: "history" };
          const by = h.by?.name ? ` by ${h.by.name}` : "";
          return (
            <li key={`${h.event}-${h.at}`}>
              <Icon name={meta.icon} />
              <div>
                <div>{`${meta.label}${by}`}</div>
                <div className="wk-person-meta">{sentLabel(h.at)}</div>
                {h.note && <div className="wk-dr-history-note">{h.note}</div>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
