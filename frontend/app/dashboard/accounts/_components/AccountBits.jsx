"use client";

import Icon from "@/components/Icon";
import { initials } from "../../activities/_components/activityConfig";

export function repNames(account) {
  return (account.assignedUsers || []).map((u) => u.displayName).filter(Boolean).join(", ");
}

export function AccountState({ isActive }) {
  return (
    <span className={`wk-state${isActive ? " wk-state--active" : ""}`}>
      {isActive ? "Active" : "Inactive"}
    </span>
  );
}

// A client's icon tile (prototype .tile). look: { icon, tone } from clientTypeLook.
export function TypeTile({ look, size = "sm" }) {
  return (
    <span className={`wk-tile wk-tile--${size} wk-tile--${look.tone}`} aria-hidden="true">
      <Icon name={look.icon} size={size === "sm" ? 16 : 19} />
    </span>
  );
}

// Tile, name and one muted line under it (meta, e.g. the email or custom field values).
export function NameCell({ name, meta, look }) {
  return (
    <div className="wk-person">
      <TypeTile look={look} />
      <div className="wk-field-name">
        <div className="wk-person-name">{name}</div>
        {meta && <div className="wk-person-meta">{meta}</div>}
      </div>
    </div>
  );
}

// Up to three rep avatars, then the names as text (read by screen readers too).
export function RepChips({ account }) {
  const users = account.assignedUsers || [];
  if (!users.length) return <span className="wk-muted">No rep</span>;
  return (
    <div className="wk-rep-chips">
      <span className="wk-avatars" aria-hidden="true">
        {users.slice(0, 3).map((u) => (
          <span key={u.userId} className="wk-avatar wk-avatar--xs">{initials(u.displayName)}</span>
        ))}
      </span>
      <span className="wk-rep-names">{repNames(account)}</span>
    </div>
  );
}
