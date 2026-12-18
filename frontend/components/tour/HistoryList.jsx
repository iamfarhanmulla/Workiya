import Icon from "@/components/Icon";
import { sentLabel } from "@/components/days/dayFormat";
import { fmtShortDate } from "@/lib/tourPrograms";

// What each history event reads as, with its icon.
export const TOUR_EVENTS = Object.freeze({
  CREATED: { label: "Draft started", icon: "note_add" },
  COPIED: { label: "Copied from last month", icon: "content_copy" },
  AUTO_FILLED: { label: "Month auto-filled", icon: "auto_fix_high" },
  DAY_SAVED: { label: "Day edited", icon: "edit" },
  DAY_CLEARED: { label: "Day cleared", icon: "ink_eraser" },
  SENT: { label: "Sent for approval", icon: "send" },
  WITHDRAWN: { label: "Taken back to edit", icon: "undo" },
  APPROVED: { label: "Approved", icon: "check_circle" },
  SENT_BACK: { label: "Sent back", icon: "undo" },
  CHANGE_REQUESTED: { label: "Change asked for", icon: "sync_alt" },
  CHANGE_APPROVED: { label: "Change approved", icon: "check_circle" },
  CHANGE_DECLINED: { label: "Change declined", icon: "cancel" },
  CHANGE_CANCELLED: { label: "Change request cancelled", icon: "cancel" },
  DAY_CHANGED: { label: "Approved day changed", icon: "edit" },
  REMINDED: { label: "Reminder sent", icon: "mail" },
});

// One history row's text. Collapsed day edits carry their own note ("9 days edited").
export function historyText(h) {
  const meta = TOUR_EVENTS[h.event] || { label: h.event };
  const by = h.by?.name ? ` by ${h.by.name}` : "";
  const when = h.date ? ` · ${fmtShortDate(h.date)}` : "";
  if (h.event === "DAY_SAVED" && h.note) return { title: `${h.note}${by}`, note: null };
  return { title: `${meta.label}${when}${by}`, note: h.note };
}

// Everything that happened to the program, newest first (as the API sends it).
export default function HistoryList({ history = [] }) {
  if (!history.length) return null;
  return (
    <section className="wk-card" aria-labelledby="tp-history-title">
      <div className="wk-card-hd">
        <h2 className="wk-card-title" id="tp-history-title">History</h2>
      </div>
      <ol className="wk-dr-history">
        {history.map((h, i) => {
          const { title, note } = historyText(h);
          return (
            // eslint-disable-next-line react/no-array-index-key -- events can share a time
            <li key={`${h.event}-${h.at}-${i}`}>
              <Icon name={(TOUR_EVENTS[h.event] || {}).icon || "history"} />
              <div>
                <div>{title}</div>
                <div className="wk-person-meta">{sentLabel(h.at)}</div>
                {note && <div className="wk-dr-history-note">{note}</div>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
