"use client";

import Modal from "@/components/Modal";
import {
  ROLE_LABELS, changeRows, describe, eventLabel,
} from "@/lib/auditLog";

function Facts({ item }) {
  const record = [item.entityType, item.entityId && `#${item.entityId}`, item.targetName]
    .filter(Boolean).join(" ");
  const facts = [
    ["When", new Date(item.performedAt).toLocaleString("en-IN", {
      dateStyle: "medium", timeStyle: "medium",
    })],
    ["Who", [item.actor.name, ROLE_LABELS[item.actor.role] || item.actor.role]
      .filter(Boolean).join(" · ")],
    ["Company", item.company?.name || "—"],
    ["Record", record || "—"],
    ["IP address", item.ipAddress || "—"],
    ["Device", item.userAgent || "—"],
  ];
  return (
    <dl className="wk-audit-facts">
      {facts.map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      ))}
    </dl>
  );
}

function Changes({ item }) {
  const rows = changeRows(item.oldValue, item.newValue);
  if (rows.length === 0) return <p className="wk-help">No values were recorded for this event.</p>;
  return (
    <div className="wk-table-wrap">
      <table className="wk-table wk-table--compact">
        <thead>
          <tr>
            <th scope="col">Field</th>
            <th scope="col">Before</th>
            <th scope="col">After</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.field} className={r.before === r.after ? "" : "is-changed"}>
              <td>{r.field}</td>
              <td>{r.before}</td>
              <td>{r.after}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Everything recorded about one entry. Read only: entries can never be changed.
export default function AuditEntryModal({ item, onClose }) {
  return (
    <Modal
      icon="history"
      title={eventLabel(item.eventType)}
      sub={describe(item)}
      labelId="audit-entry-title"
      size="lg"
      onClose={onClose}
      footer={(
        <button type="button" className="wk-btn wk-btn--secondary" onClick={onClose}>Close</button>
      )}
    >
      <p><code className="wk-code-tag">{item.eventType}</code></p>
      <Facts item={item} />
      <h3 className="wk-form-heading" style={{ margin: "16px 0 8px" }}>Values</h3>
      <Changes item={item} />
    </Modal>
  );
}
