"use client";

import Icon from "@/components/Icon";
import { accuracyPct, gpsGoodEnough } from "@/lib/clientLocations";

// "±12 m": green with a GPS icon within the limit, amber with a warning above it.
// weak: the server's verdict (a request's WEAK_GPS check), used instead of the limit.
export function Accuracy({ metres, limit, weak }) {
  if (!Number.isFinite(metres)) return <span className="wk-geo-acc">—</span>;
  const ok = weak === undefined ? gpsGoodEnough(metres, limit) : !weak;
  return (
    <span className={`wk-geo-acc ${ok ? "is-ok" : "is-warn"}`}>
      <Icon name={ok ? "gps" : "warning"} size={14} />
      {`±${metres} m`}
      {!ok && <span className="wk-sr"> (weak GPS)</span>}
    </span>
  );
}

// The live GPS accuracy bar. gps: useGpsWatch(); limit: the rules' tagAccuracyM.
export default function GpsBar({ label = "Your GPS", gps, limit }) {
  const metres = gps.position?.accuracyM;
  const ok = gpsGoodEnough(metres, limit);
  return (
    <>
      <div className="wk-geo-gps">
        <span>{label}</span>
        <span
          className={`wk-geo-bar${ok ? "" : " is-weak"}`}
          role="meter"
          aria-label="GPS accuracy"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={accuracyPct(metres, limit)}
          aria-valuetext={Number.isFinite(metres) ? `±${metres} metres` : "Waiting for GPS"}
        >
          <span style={{ width: `${accuracyPct(metres, limit)}%` }} />
        </span>
        {Number.isFinite(metres)
          ? <Accuracy metres={metres} limit={limit} />
          : <span className="wk-muted">{gps.denied ? "Off" : "Finding…"}</span>}
      </div>
      {gps.error && <p role="alert" className="wk-geo-gps-error">{gps.error}</p>}
    </>
  );
}
