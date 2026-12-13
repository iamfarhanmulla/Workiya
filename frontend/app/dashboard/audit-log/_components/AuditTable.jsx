"use client";

import RowButton from "@/components/RowButton";
import { ROLE_LABELS, describe, whenLabel } from "@/lib/auditLog";

const muted = (value) => value || <span className="wk-muted">—</span>;

function Who({ actor }) {
  return (
    <div className="wk-audit-who">
      <b>{actor.name}</b>
      {actor.role && <span>{ROLE_LABELS[actor.role] || actor.role}</span>}
    </div>
  );
}

// One page of entries. onOpen(item): show everything about an entry.
export default function AuditTable({ items, onOpen }) {
  return (
    <div className="wk-table-wrap">
      <table className="wk-table">
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Who</th>
            <th scope="col">Company</th>
            <th scope="col">Event</th>
            <th scope="col">Details</th>
            <th scope="col">IP</th>
            <th scope="col" className="col-actions"><span className="wk-sr">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td className="wk-nowrap">{whenLabel(item.performedAt)}</td>
              <td><Who actor={item.actor} /></td>
              <td>{muted(item.company?.name)}</td>
              <td><code className="wk-code-tag">{item.eventType}</code></td>
              <td className="wk-audit-details">{describe(item)}</td>
              <td className="wk-muted wk-nowrap">{item.ipAddress || "—"}</td>
              <td className="col-actions">
                <div className="wk-row-actions">
                  <RowButton icon="visibility" label="View" onClick={() => onOpen(item)} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
