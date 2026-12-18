import Icon from "@/components/Icon";
import { sentLabel } from "@/components/days/dayFormat";
import { CHANGE_STATUS, fmtShortDate } from "@/lib/tourPrograms";

const side = (s) => (s?.areas?.length ? s.areas.join(", ") : s?.dayType || "—");

// "Marathahalli, Whitefield → Whitefield only" style summary of one request.
export function changeSummary(cr) {
  const before = side(cr.before);
  const after = side(cr.after);
  if (before !== after) return `${before} → ${after}`;
  const parts = [];
  if (cr.added?.length) parts.push(`${cr.added.length} added`);
  if (cr.removed?.length) parts.push(`${cr.removed.length} removed`);
  return parts.length ? `${after}: ${parts.join(", ")}` : after;
}

function subLine(cr) {
  if (cr.status === "PENDING") return `Sent ${sentLabel(cr.createdAt)} · ${cr.reasonText || ""}`;
  if (cr.decisionNote) return `"${cr.decisionNote}"`;
  const who = cr.decidedBy?.name ? ` by ${cr.decidedBy.name}` : "";
  if (!cr.decidedAt) return "";
  return `${CHANGE_STATUS[cr.status]?.label || cr.status} ${sentLabel(cr.decidedAt)}${who}`;
}

// The month's change requests, newest first. onCancel(id) for my own waiting ones.
export default function ChangeRequestsCard({ items = [], busy, onCancel }) {
  if (!items.length) return null;
  return (
    <section className="wk-card" aria-labelledby="tp-cr-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="tp-cr-title">Change requests</h2>
          <div className="wk-card-sub">This month</div>
        </div>
      </div>
      <ul className="wk-tp-sec wk-tp-issues">
        {items.map((cr) => {
          const meta = CHANGE_STATUS[cr.status] || { label: cr.status, pill: "wk-pill" };
          return (
            <li key={cr.id} className="wk-tp-issue">
              <span className="wk-tile wk-tile--sm wk-tile--gr" aria-hidden="true">
                <Icon name="sync_alt" />
              </span>
              <div className="wk-tp-issue-main">
                <div className="wk-tp-fs-h">
                  <b>{fmtShortDate(cr.date)}</b>
                  <span className={meta.pill}>{meta.label}</span>
                </div>
                {changeSummary(cr)}
                <small>{subLine(cr)}</small>
                {cr.canCancel && onCancel && (
                  <button
                    type="button"
                    className="wk-btn wk-btn--ghost wk-btn--xs wk-btn--ghost-danger"
                    disabled={busy}
                    onClick={() => onCancel(cr.id)}
                  >
                    Cancel request
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
