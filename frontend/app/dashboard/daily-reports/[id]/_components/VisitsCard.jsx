"use client";

import Icon from "@/components/Icon";
import Paged from "@/components/Paged";
import { EmptyState } from "@/components/DataStates";
import { pillClass } from "@/components/days/DayBits";
import { fmtTime } from "@/lib/workDays";
import { visitLocationTags } from "@/lib/clientLocations";
import {
  fmtDistance, planPill, routeUrl, tourPlanPill,
} from "./detailModel";

// What happened with the client's location during the visit, or that it has none.
function LocationTags({ visit }) {
  return visitLocationTags(visit).map((tag) => (
    <span key={tag.key} className={`wk-cc-tag wk-cc-tag--${tag.tone}`}>
      {tag.icon && <Icon name={tag.icon} size={12} />}
      {tag.label}
    </span>
  ));
}

function ClientCell({ visit }) {
  const { client, companions = [] } = visit;
  const sub = [client?.typeName, client?.category, visit.area].filter(Boolean);
  if (companions.length) sub.push(`with ${companions.map((p) => p.name).join(", ")}`);
  return (
    <div className="wk-field-name">
      <span className="wk-person-name">
        {client?.name || "—"}
        {visit.clientPending && <span className="wk-cc-tag">New client</span>}
        {visit.clientRejected && <span className="wk-cc-tag wk-cc-tag--bad">Rejected client</span>}
        <LocationTags visit={visit} />
      </span>
      {sub.length > 0 && <span className="wk-person-meta">{sub.join(" · ")}</span>}
    </div>
  );
}

function LocationCell({ visit }) {
  const distance = fmtDistance(visit.distanceM);
  if (!distance) return "—";
  return (
    <span className={`wk-dr-loc${visit.far ? " is-far" : ""}`}>
      <Icon name={visit.far ? "location_off" : "location_on"} size={15} />
      {`${distance} from saved`}
      {visit.far && <span className="wk-sr"> (far from the saved location)</span>}
    </span>
  );
}

function PlanCell({ pill }) {
  return (
    <span className={`${pillClass(pill.tone)} wk-pill--plain wk-tpr-plan-pill`}>
      {pill.icon && <Icon name={pill.icon} size={14} />}
      {pill.label}
    </span>
  );
}

function rowClass(visit, pill) {
  if (visit.far) return "wk-dr-far-row";
  return pill.icon === "route-off" ? "wk-tpr-off-row" : undefined;
}

// tour: the day has an approved monthly plan (the column then reads against it).
function VisitRow({ visit, tour }) {
  const pill = tour ? tourPlanPill(visit) : planPill(visit);
  return (
    <tr className={rowClass(visit, pill)}>
      <td>{visit.done ? fmtTime(visit.time) : "—"}</td>
      <td><ClientCell visit={visit} /></td>
      <td>{visit.minutes == null ? "—" : `${visit.minutes} min`}</td>
      <td><LocationCell visit={visit} /></td>
      <td><PlanCell pill={pill} /></td>
      <td className="wk-dr-outcome">{(visit.done ? visit.outcome : visit.reason) || "—"}</td>
    </tr>
  );
}

function VisitsTable({ rows, planLabel }) {
  return (
    <div className="wk-table-wrap">
      <table className="wk-table wk-day-table wk-dr-visits">
        <thead>
          <tr>
            {["Time", "Client", "Spent", "Location check", planLabel || "Plan", "Outcome"]
              .map((h) => <th key={h} scope="col">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((v) => (
            <VisitRow
              key={`${v.submissionId ?? "a"}-${v.activityId ?? "s"}`}
              visit={v}
              tour={Boolean(planLabel)}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

// The day's visits in time order (planned-not-done last), with the route on Google Maps.
// planWord: the company's word for the monthly plan; the Plan column reads against the approved
// plan when the day has one.
export default function VisitsCard({ day, planWord }) {
  const planLabel = day.plan ? planWord : null;
  const visits = day.visitList || [];
  const route = routeUrl(day);
  return (
    <section className="wk-card wk-field-list" aria-labelledby="dr-visits-title">
      <div className="wk-card-hd">
        <h2 className="wk-card-title" id="dr-visits-title">Visits</h2>
        <span className="wk-muted">
          In order of time
          {route && (
            <>
              {" · "}
              <a className="wk-lnk" href={route} target="_blank" rel="noopener noreferrer">
                Open route in Google Maps
              </a>
            </>
          )}
        </span>
      </div>
      {visits.length === 0 ? <EmptyState icon="how_to_reg" title="No visits on this day" /> : (
        <Paged items={visits}>
          {(rows) => <VisitsTable rows={rows} planLabel={planLabel} />}
        </Paged>
      )}
    </section>
  );
}
