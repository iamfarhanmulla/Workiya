"use client";

import Link from "next/link";
import { describe, whenLabel } from "@/lib/auditLog";

const ICONS = Object.freeze({
  COMPANY_CREATED: "add_business",
  COMPANY_STATUS_CHANGED: "toggle_on",
  COMPANY_PLAN_CHANGED: "workspace_premium",
  COMPANY_MODULES_CHANGED: "extension",
  PERMISSION_CHANGED: "admin_panel_settings",
  USER_INVITED: "forward_to_inbox",
  USER_IMPORTED: "upload_file",
});

// The latest platform changes from the audit log.
export default function RecentActivity({ items }) {
  return (
    <section className="wk-card" aria-labelledby="recent-title">
      <div className="wk-card-hd">
        <h2 className="wk-card-title" id="recent-title">Recent activity</h2>
        <Link href="/dashboard/audit-log">Audit log</Link>
      </div>
      {items.length === 0 ? (
        <p className="wk-card-bd wk-muted">No changes yet.</p>
      ) : (
        <ul className="wk-recent">
          {items.map((item) => (
            <li key={item.id}>
              <span className="material-symbols-outlined" aria-hidden="true">
                {ICONS[item.eventType] || "history"}
              </span>
              <span>
                <b>{describe(item)}</b>
                {item.company && ` · ${item.company.name}`}
                <small>{`by ${item.actor.name} · ${whenLabel(item.performedAt)}`}</small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
