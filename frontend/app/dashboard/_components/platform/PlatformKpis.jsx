"use client";

import StatTile from "@/components/StatTile";

function changeText(change) {
  if (change === null || change === undefined) return "no visits last month";
  return `${change > 0 ? "+" : ""}${change}% vs last month`;
}

// The five numbers at the top. attention: how many companies need attention.
export default function PlatformKpis({ totals, attention }) {
  const tiles = [
    ["domain", "Active companies", totals.activeCompanies,
      `+${totals.newCompanies} this month · ${totals.inactiveCompanies} inactive`],
    ["group", "Users", totals.users, `${totals.activeUsers} active in the last 7 days`],
    ["task_alt", "Visits this month", totals.visitsThisMonth, changeText(totals.visitsChange)],
    ["forward_to_inbox", "Pending invites", totals.pendingInvites,
      `${totals.expiredInvites} expired · ${totals.failedEmails} emails failed`],
  ];
  return (
    <div className="wk-kpis wk-kpis--5">
      {tiles.map(([icon, label, value, foot]) => (
        <StatTile key={label} icon={icon} label={label} value={value}>
          <span className="wk-stat-foot">{foot}</span>
        </StatTile>
      ))}
      <div className={attention > 0 ? "wk-stat-warn" : ""}>
        <StatTile
          icon="error"
          label="Need attention"
          value={attention}
          tone={attention > 0 ? "warning" : undefined}
        >
          <span className="wk-stat-foot">
            {attention > 0 ? "companies · fix list below" : "all good"}
          </span>
        </StatTile>
      </div>
    </div>
  );
}
