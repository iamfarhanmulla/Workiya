"use client";

import Icon from "@/components/Icon";
import PersonCell from "@/components/PersonCell";
import RowButton from "@/components/RowButton";
import { companyTone } from "@/lib/companyTone";
import { initials } from "@/lib/format";
import { ROLE_LABELS, describe, whenLabel } from "@/lib/auditLog";
import { areaOf } from "./auditLook";

// Who did it: a person, or the system / someone not signed in (no person behind it).
function Who({ actor }) {
  if (actor.id == null) {
    return (
      <div className="wk-person">
        <span className="wk-avatar wk-avatar--slate" aria-hidden="true">
          <Icon name={actor.name === "System" ? "smart_toy" : "help"} size={15} />
        </span>
        <div className="wk-person-name">{actor.name}</div>
      </div>
    );
  }
  const role = actor.role ? ROLE_LABELS[actor.role] || actor.role : null;
  return <PersonCell name={actor.name} sub={role} />;
}

// The company with its steady colour badge; "—" for platform-wide entries.
export function CompanyBadge({ company }) {
  if (!company) return <span className="wk-muted">—</span>;
  return (
    <span className="wk-ctl-co">
      <span
        className="wk-ctl-co-dot"
        style={{ "--co": companyTone(company.id) }}
        aria-hidden="true"
      >
        {initials(company.name)}
      </span>
      <span>{company.name}</span>
    </span>
  );
}

function Row({ item, categories, onOpen }) {
  const area = areaOf(item, categories);
  return (
    <tr>
      <td className="wk-nowrap">{whenLabel(item.performedAt)}</td>
      <td><Who actor={item.actor} /></td>
      <td><CompanyBadge company={item.company} /></td>
      <td><span className={`wk-pill wk-pill--${area.tone}`}>{area.label}</span></td>
      <td className="wk-ctl-action">
        <b>{describe(item)}</b>
        <code className="wk-code-tag">{item.eventType}</code>
      </td>
      <td className="wk-mono wk-muted wk-nowrap">{item.ipAddress || "—"}</td>
      <td className="col-actions">
        <div className="wk-row-actions">
          <RowButton icon="chevron_right" label="View" onClick={() => onOpen(item)} />
        </div>
      </td>
    </tr>
  );
}

// One page of entries. categories: the event groups, for each entry's area pill.
// onOpen(item): show everything about an entry.
export default function AuditTable({ items, categories, onOpen }) {
  return (
    <div className="wk-table-wrap">
      <table className="wk-table">
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Person</th>
            <th scope="col">Company</th>
            <th scope="col">Area</th>
            <th scope="col">Action</th>
            <th scope="col">IP address</th>
            <th scope="col" className="col-actions"><span className="wk-sr">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <Row key={item.id} item={item} categories={categories} onOpen={onOpen} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
