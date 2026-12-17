"use client";

import Icon from "@/components/Icon";
import Paged from "@/components/Paged";
import { EmptyState } from "@/components/DataStates";
import { pillClass } from "@/components/days/DayBits";
import { fmtTime } from "@/lib/workDays";
import { fmtDistance, planPill, routeUrl } from "./detailModel";

function ClientCell({ visit }) {
  const { client, companions = [] } = visit;
  const sub = [client?.typeName, client?.category].filter(Boolean);
  if (companions.length) sub.push(`with ${companions.map((p) => p.name).join(", ")}`);
  return (
    <div className="wk-field-name">
      <span className="wk-person-name">{client?.name || "—"}</span>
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

function VisitRow({ visit }) {
  const pill = planPill(visit);
  return (
    <tr className={visit.far ? "wk-dr-far-row" : undefined}>
      <td>{visit.done ? fmtTime(visit.time) : "—"}</td>
      <td><ClientCell visit={visit} /></td>
      <td>{visit.area || "—"}</td>
      <td>{visit.minutes == null ? "—" : `${visit.minutes} min`}</td>
      <td><LocationCell visit={visit} /></td>
      <td><span className={`${pillClass(pill.tone)} wk-pill--plain`}>{pill.label}</span></td>
      <td className="wk-tt-wrap">{(visit.done ? visit.outcome : visit.reason) || "—"}</td>
    </tr>
  );
}

function VisitsTable({ rows }) {
  return (
    <div className="wk-table-wrap">
      <table className="wk-table">
        <thead>
          <tr>
            {["Time", "Client", "Area", "Spent", "Location check", "Plan", "Outcome"]
              .map((h) => <th key={h} scope="col">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((v) => (
            <VisitRow key={`${v.submissionId ?? "a"}-${v.activityId ?? "s"}`} visit={v} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

// The day's visits in time order (planned-not-done last), with the route on Google Maps.
export default function VisitsCard({ day }) {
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
        <Paged items={visits}>{(rows) => <VisitsTable rows={rows} />}</Paged>
      )}
    </section>
  );
}
