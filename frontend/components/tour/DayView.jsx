import Icon from "@/components/Icon";
import { sentLabel } from "@/components/days/dayFormat";
import { hasDone } from "./tourModel";

// The reviewer's comments on one day; onDelete(comment) for the author's own.
export function DayComments({ comments = [], onDelete, busy }) {
  if (!comments.length) return null;
  return (
    <ul className="wk-tp-cmts" aria-label="Comments on this day">
      {comments.map((c) => (
        <li key={c.id}>
          <Icon name="chat_bubble" size={15} />
          <div>
            <div>{c.body}</div>
            <div className="wk-person-meta">
              {`${c.by?.name || "Reviewer"} · ${sentLabel(c.at)}`}
            </div>
          </div>
          {c.canDelete && onDelete && (
            <button
              type="button"
              className="wk-btn wk-btn--ghost wk-btn--icon wk-btn--xs"
              disabled={busy}
              onClick={() => onDelete(c)}
              title="Delete comment"
            >
              <Icon name="delete" label="Delete comment" size={15} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function Row({ label, children }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function clientsText(day) {
  const names = day.clients.map((c) => c.name).join(", ");
  const done = hasDone(day) ? ` · ${day.done} of ${day.visits} done` : "";
  return `${day.visits}${done}${names ? ` · ${names}` : ""}`;
}

// A planned day, read only: type, areas, clients, joint working and the note.
export default function DayView({ day }) {
  if (!day.planned) return <p className="wk-muted">Nothing is planned for this day.</p>;
  const field = day.dayType?.visitsExpected;
  return (
    <dl className="wk-tp-view">
      <Row label="Day type">{day.dayType?.name}</Row>
      {field && <Row label="Areas">{day.areas.map((a) => a.name).join(", ") || "—"}</Row>}
      {field && <Row label="Clients">{clientsText(day)}</Row>}
      {day.joint && <Row label="Joint working">{day.joint.name}</Row>}
      {day.teamJoint?.length > 0 && (
        <Row label="With you">{day.teamJoint.map((p) => p.name).join(", ")}</Row>
      )}
      {day.note && <Row label="Note">{day.note}</Row>}
    </dl>
  );
}
