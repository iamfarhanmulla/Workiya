"use client";

import Icon from "@/components/Icon";
import { ROLE_CHOICES } from "@/lib/permissions";

// What each role is for (prototype role cards). Words only: no counts are invented here.
const ROLE_LOOKS = Object.freeze({
  ADMIN: {
    icon: "admin_panel_settings",
    tone: "acc",
    text: "Everything in the company. Always full access.",
    pill: "Built-in",
  },
  MANAGER: {
    icon: "groups",
    tone: "bl",
    text: "Leads a team. Access can reach everyone below them in Reports to.",
    pill: "Can change",
  },
  EMPLOYEE: {
    icon: "person",
    tone: "or",
    text: "Works on their own records, unless you give them more.",
    pill: "Can change",
  },
});

function RoleCard({ role, selected, onSelect }) {
  const look = ROLE_LOOKS[role.value];
  const nameId = `role-card-${role.value}`;
  const pillTone = role.value === "ADMIN" ? "accent" : "neutral";
  return (
    <button
      type="button"
      className="wk-card wk-ctl-role"
      aria-pressed={selected}
      aria-labelledby={nameId}
      aria-describedby={`${nameId}-text`}
      onClick={() => onSelect(role.value)}
    >
      <span className="wk-ctl-role-top">
        <span className={`wk-tile wk-tile--${look.tone}`} aria-hidden="true">
          <Icon name={look.icon} />
        </span>
        <span className={`wk-pill wk-pill--plain wk-pill--${pillTone}`}>
          {look.pill}
        </span>
      </span>
      <span className="wk-ctl-role-name" id={nameId}>{role.label}</span>
      <span className="wk-ctl-role-text" id={`${nameId}-text`}>{look.text}</span>
    </button>
  );
}

// Picks the role whose access the grid shows. The pressed card is the open role.
export default function RoleCards({ value, onChange }) {
  return (
    <div className="wk-ctl-roles" role="group" aria-label="Role">
      {ROLE_CHOICES.map((r) => (
        <RoleCard key={r.value} role={r} selected={value === r.value} onSelect={onChange} />
      ))}
    </div>
  );
}
