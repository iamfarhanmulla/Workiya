"use client";

import Icon from "@/components/Icon";
import RowButton from "@/components/RowButton";
import {
  ROLE_LABELS, describe, eventLabel, whenLabel,
} from "@/lib/auditLog";

// Icon and tile tone per kind of event, by the event code's first word.
const LOOKS = Object.freeze([
  ["AUTH", { icon: "login", tone: "gr" }],
  ["USER", { icon: "person_add", tone: "acc" }],
  ["INVITE", { icon: "forward_to_inbox", tone: "acc" }],
  ["COMPANY", { icon: "apartment", tone: "bl" }],
  ["MISSED", { icon: "location_off", tone: "or" }],
  ["NIGHTLY", { icon: "schedule", tone: "or" }],
]);
const DEFAULT_LOOK = Object.freeze({ icon: "history", tone: "gr" });

export function lookOf(eventType = "") {
  const found = LOOKS.find(([prefix]) => eventType.startsWith(prefix));
  return found ? found[1] : DEFAULT_LOOK;
}

function whoLine(item) {
  const role = item.actor?.role ? ROLE_LABELS[item.actor.role] || item.actor.role : "";
  return [item.actor?.name, role].filter(Boolean).join(" · ");
}

// Audit entries as a timeline, newest first. onOpen(item): optional "View" for every entry.
export default function ActivityTimeline({ items, onOpen }) {
  return (
    <ol className="wk-co-tl">
      {items.map((item) => {
        const look = lookOf(item.eventType);
        return (
          <li key={item.id} className="wk-tl-e">
            <span className={`wk-tile wk-tile--sm wk-tile--${look.tone}`} aria-hidden="true">
              <Icon name={look.icon} size={15} />
            </span>
            <div className="wk-li-main">
              <small>{`${whenLabel(item.performedAt)} · ${whoLine(item)}`}</small>
              <b>{eventLabel(item.eventType)}</b>
              <small>{describe(item)}</small>
            </div>
            {onOpen && <RowButton icon="visibility" label="View" onClick={() => onOpen(item)} />}
          </li>
        );
      })}
    </ol>
  );
}
