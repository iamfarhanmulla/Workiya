"use client";

import Tabs, { tabPanelProps } from "@/components/Tabs";
import InviteStatusPill from "@/components/invites/InviteStatusPill";
import { isPendingInvite } from "@/components/invites/inviteStatus";
import { statusTabs } from "./peopleList";

// Header of a people list card: title and line on the left, search and filters on the right.
export function ListHead({ title, sub, children }) {
  return (
    <div className="wk-po-list-hd">
      <div>
        <h2 className="wk-card-title">{title}</h2>
        {sub && <p className="wk-card-sub">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

// Status tabs with counts above the list; children is the list, shown as the tab panel.
// rows: the list after search and company; status / onStatus: the chosen tab ("All"...).
export function StatusTabs({
  rows, status, onStatus, idPrefix, label, children,
}) {
  return (
    <>
      <div className="wk-po-tabs">
        <Tabs
          items={statusTabs(rows, status)}
          active={status}
          onChange={onStatus}
          label={label}
          idPrefix={idPrefix}
        />
      </div>
      <div {...tabPanelProps(idPrefix, status)}>{children}</div>
    </>
  );
}

// The Status cell: a pending invite shows its pill; anyone else gets an on/off switch for
// their account beside their state (Active, Inactive or Temporary password).
export function AccountStatus({ row, onToggle }) {
  if (isPendingInvite(row)) return <InviteStatusPill row={row} />;
  return (
    <div className="wk-po-status">
      <span className="wk-switch">
        <input
          type="checkbox"
          role="switch"
          aria-label="Account active"
          checked={Boolean(row.IsActive)}
          onChange={() => onToggle(row)}
        />
      </span>
      <InviteStatusPill row={row} />
    </div>
  );
}
