"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
import { describe, whenLabel } from "@/lib/auditLog";

// Icon tile per event (prototype timeline); other events get a plain history tile.
const TILES = Object.freeze({
  COMPANY_CREATED: { icon: "add_business", tone: "acc" },
  COMPANY_STATUS_CHANGED: { icon: "toggle_on", tone: "ok" },
  COMPANY_PLAN_CHANGED: { icon: "swap_horiz", tone: "gr" },
  COMPANY_MODULES_CHANGED: { icon: "extension", tone: "acc" },
  PERMISSION_CHANGED: { icon: "admin_panel_settings", tone: "bl" },
  USER_INVITED: { icon: "forward_to_inbox", tone: "acc" },
  USER_IMPORTED: { icon: "group_add", tone: "acc" },
});
const OTHER = { icon: "history", tone: "gr" };

function Entry({ item }) {
  const tile = TILES[item.eventType] || OTHER;
  const when = whenLabel(item.performedAt);
  return (
    <li className="wk-tl-e">
      <span className={`wk-tile wk-tile--sm wk-tile--${tile.tone}`} aria-hidden="true">
        <Icon name={tile.icon} />
      </span>
      <div>
        <small>{item.company ? `${when} · ${item.company.name}` : when}</small>
        <b>{describe(item)}</b>
        <small>{`by ${item.actor.name}`}</small>
      </div>
    </li>
  );
}

// The latest platform changes from the audit log, as a timeline.
export default function RecentActivity({ items }) {
  return (
    <section className="wk-card" aria-labelledby="recent-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="recent-title">Recent activity</h2>
          <p className="wk-card-sub">Audit log · latest changes</p>
        </div>
        <Link className="wk-lnk" href="/dashboard/audit-log">
          Audit log
          <Icon name="arrow_forward" size={16} />
        </Link>
      </div>
      <div className="wk-card-bd">
        {items.length === 0 ? (
          <p className="wk-muted">No changes yet.</p>
        ) : (
          <ul className="wk-pd-list">
            {items.map((item) => <Entry key={item.id} item={item} />)}
          </ul>
        )}
      </div>
    </section>
  );
}
