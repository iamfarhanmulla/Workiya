"use client";

import Icon from "@/components/Icon";
import { mapsUrl } from "@/lib/clientLocations";
import { layoutDiagram, MAP_H, MAP_W } from "@/lib/geoDiagram";

// Colours come from the theme tokens, so the diagram follows light and dark mode.
export const NEW_C = "var(--accent-text)";
export const OLD_C = "var(--color-text-muted)";
export const CHK_C = "var(--color-info-fg)";

const PIN_PATH = "M0 0 C-9 -12 -13 -18 -13 -25 A13 13 0 1 1 13 -25 C13 -18 9 -12 0 0Z";

function Pin({
  at, colour, label, hollow,
}) {
  const left = at.side === "left";
  return (
    <g transform={`translate(${at.x},${at.y})`}>
      <path
        d={PIN_PATH}
        fill={hollow ? "var(--color-surface)" : colour}
        stroke={colour}
        strokeWidth="2.5"
      />
      <circle cx="0" cy="-25" r="4.5" fill={hollow ? colour : "var(--color-surface)"} />
      <text
        x={left ? -18 : 18}
        y="-22"
        textAnchor={left ? "end" : "start"}
        className="wk-geo-pin-label"
      >
        {label}
      </text>
    </g>
  );
}

function ScaleBar({ scale, height }) {
  const w = Math.round(scale.px);
  return (
    <g transform={`translate(${MAP_W - 24 - w},${height - 22})`} className="wk-geo-scale">
      <path d={`M0 -5 V0 H${w} V-5`} fill="none" strokeWidth="2" />
      <text x={w / 2} y="-9" textAnchor="middle">{scale.label}</text>
    </g>
  );
}

function DistanceLine({ line }) {
  return (
    <>
      <line
        x1={line.a.x}
        y1={line.a.y}
        x2={line.b.x}
        y2={line.b.y}
        className="wk-geo-line"
        strokeWidth="2"
        strokeDasharray="6 5"
      />
      <text
        x={line.label.x}
        y={line.label.y}
        textAnchor={line.label.anchor}
        className="wk-geo-line-label"
      >
        {line.text}
      </text>
    </>
  );
}

// The colour of each check-in dot: for a move the newest three stand out.
const dotColour = (move, i) => (!move || i < 3 ? CHK_C : OLD_C);

function legendFor(move, hasDots) {
  const items = move
    ? [[OLD_C, "Saved now / older visits"], [NEW_C, "Asked for"]]
    : [[NEW_C, "Tagged spot"]];
  if (hasDots) items.push([CHK_C, move ? "Last 3 check-ins" : "Earlier check-ins"]);
  return items;
}

function Legend({ items }) {
  return (
    <div className="wk-geo-legend">
      {items.map(([c, t]) => (
        <span key={t}>
          <i style={{ background: c }} />
          {t}
        </span>
      ))}
    </div>
  );
}

function MapsLink({ location }) {
  return (
    <a
      className="wk-btn wk-btn--secondary wk-btn--sm wk-geo-open"
      href={mapsUrl(location.latitude, location.longitude)}
      target="_blank"
      rel="noopener noreferrer"
    >
      <Icon name="open_in_new" />
      Open in Google Maps
    </a>
  );
}

// The to-scale picture for a location request. location: the request's location
// ({ kind, latitude, longitude, accuracyM, from, distanceFromSavedM }); checkIns: the detail's
// earlier check-ins.
export default function GeoDiagram({ location, checkIns = [] }) {
  const move = location.kind === "MOVE" && Boolean(location.from);
  const map = layoutDiagram({
    spot: location,
    from: move ? location.from : null,
    checkIns,
    distance: location.distanceFromSavedM,
  });
  const legend = legendFor(move, map.checkIns.length > 0);
  return (
    <div className="wk-geo-map">
      <svg
        viewBox={`0 0 ${MAP_W} ${MAP_H}`}
        role="img"
        aria-label={`Location diagram, scale bar ${map.scale.label}`}
      >
        {map.ring && (
          <circle cx={map.ring.x} cy={map.ring.y} r={map.ring.r} className="wk-geo-ring" />
        )}
        {map.line && <DistanceLine line={map.line} />}
        {map.checkIns.map((d, i) => (
          <circle
            key={`${d.x}-${d.y}-${i}`} // eslint-disable-line react/no-array-index-key
            cx={d.x}
            cy={d.y}
            r="5"
            fill={dotColour(move, i)}
            stroke="var(--color-surface)"
            strokeWidth="2"
          />
        ))}
        {map.from && <Pin at={map.from} colour={OLD_C} label="Saved now" hollow />}
        <Pin at={map.spot} colour={NEW_C} label={move ? "Asked for" : "Tagged spot"} />
        <ScaleBar scale={map.scale} height={MAP_H} />
      </svg>
      <Legend items={legend} />
      <MapsLink location={location} />
    </div>
  );
}
