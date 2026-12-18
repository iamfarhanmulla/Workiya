"use client";

import Icon from "@/components/Icon";
import PersonCell from "@/components/PersonCell";
import { Meter } from "@/components/DataStates";
import { pillClass } from "@/components/days/DayBits";
import { personSub } from "@/components/days/dayFormat";
import { fmtTime } from "@/lib/workDays";
import {
  ROW_STATUS, lastActivityText, plannedArea, rowMapLink,
} from "./teamTodayModel";

function StatusCell({ row, sentLabel }) {
  const meta = ROW_STATUS[row.status] || { label: row.status, tone: "neutral" };
  let { label } = meta;
  if (row.status === "NON_FIELD" && row.dayType) label = row.dayType;
  if (row.status === "REPORT_SENT") label = sentLabel;
  return <span className={pillClass(meta.tone)}>{label}</span>;
}

function StartedCell({ row }) {
  if (!row.startedAt) return "—";
  const place = row.start?.address;
  return (
    <span className="wk-tt-started">
      <span className="wk-tt-time">{fmtTime(row.startedAt)}</span>
      {place && <span>{`· ${place}`}</span>}
      {row.late && <span className="wk-pill wk-pill--warn wk-pill--plain">late</span>}
    </span>
  );
}

function VisitsCell({ row }) {
  if (row.planned > 0) {
    const pct = Math.min(100, Math.round((row.visitsDone / row.planned) * 100));
    return <Meter pct={pct} label={`${row.visitsDone} of ${row.planned}`} showLabel />;
  }
  return row.visitsDone > 0 ? `${row.visitsDone} done` : "—";
}

const MATCH = {
  IN_PLAN: { label: "In plan", icon: "check_circle", cls: "" },
  AWAY: { label: "Not in plan now", icon: "route-off", cls: " is-away" },
};

// Today's approved plan: areas, "n clients" and whether the last visit is inside it.
// clients: the company's word for many clients.
function PlannedAreaCell({ row, clients }) {
  const plan = plannedArea(row);
  if (!plan) return "—";
  const match = MATCH[plan.match];
  return (
    <div className="wk-tpr-planned">
      {plan.areas && <b>{plan.areas}</b>}
      {plan.clients !== null && <span className="wk-muted">{`${plan.clients} ${clients}`}</span>}
      {match && (
        <span className={`wk-tpr-match${match.cls}`}>
          <Icon name={match.icon} size={14} />
          {match.label}
        </span>
      )}
    </div>
  );
}

function RowActions({ row }) {
  const map = rowMapLink(row);
  const { name, phone } = row.user;
  return (
    <div className="wk-tt-actions">
      {phone && (
        <a className="wk-btn wk-btn--secondary wk-btn--sm" href={`tel:${phone}`}>
          <Icon name="call" size={16} />
          <span>Call</span>
          <span className="wk-sr">{` ${name}`}</span>
        </a>
      )}
      {map && (
        <a
          className="wk-btn wk-btn--secondary wk-btn--sm"
          href={map}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Icon name="map" size={16} />
          <span>Map</span>
          <span className="wk-sr">{` for ${name} (opens Google Maps)`}</span>
        </a>
      )}
    </div>
  );
}

function TeamRow({ row, sentLabel, plan }) {
  return (
    <tr>
      <td><PersonCell name={row.user.name} sub={personSub(row.user)} /></td>
      <td><StatusCell row={row} sentLabel={sentLabel} /></td>
      <td>{row.dayType || "—"}</td>
      <td><StartedCell row={row} /></td>
      <td className="wk-tt-visits"><VisitsCell row={row} /></td>
      {plan && <td className="wk-tpr-col"><PlannedAreaCell row={row} clients={plan.clients} /></td>}
      <td className="wk-tt-wrap">{lastActivityText(row.lastActivity)}</td>
      <td className="wk-tt-with">{row.companions?.length ? row.companions.join(", ") : "—"}</td>
      <td className="col-actions"><RowActions row={row} /></td>
    </tr>
  );
}

// One page of people with their day so far. sentLabel: e.g. "Daily report sent". plan: for a
// company with monthly plans, { heading, clients } of the Planned area column (else null).
export default function TeamTodayTable({ rows, sentLabel, plan = null }) {
  return (
    <div className="wk-table-wrap">
      <table className="wk-table wk-day-table wk-tt-table">
        <thead>
          <tr>
            <th scope="col">Person</th>
            <th scope="col">Status</th>
            <th scope="col">Day type</th>
            <th scope="col">Started</th>
            <th scope="col">Visits vs plan</th>
            {plan && <th scope="col" className="wk-tpr-col">{plan.heading}</th>}
            <th scope="col">Last activity</th>
            <th scope="col">Working with</th>
            <th scope="col" className="col-actions"><span className="wk-sr">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <TeamRow key={row.user.id} row={row} sentLabel={sentLabel} plan={plan} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
