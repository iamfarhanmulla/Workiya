// Lays out the review drawer's location diagram to scale: the asked-for spot, the saved spot
// (for a move) and earlier check-ins as screen points in a width x height box, one metre the
// same number of pixels both ways, with a rounded scale bar and the distance line's label
// placed beside (never on) the line. No map service is used.
import { metresText } from "@/lib/clientLocations";

export const MAP_W = 600;
export const MAP_H = 260;
// Room around the points: pin labels at the sides, pin heads and the maps link at the top,
// the legend and the scale bar at the bottom.
export const PAD = Object.freeze({ x: 110, top: 70, bottom: 48 });
const MIN_SPAN_M = 120;
const M_PER_DEG = 111320;
const SCALE_PX = 110;
const LABEL_GAP = 14;

const finite = (p) => p && Number.isFinite(Number(p.latitude))
  && Number.isFinite(Number(p.longitude));

// A point in metres east (x) and north (y) of the origin (fine at a few km).
function toLocal(p, origin) {
  const cos = Math.cos((Number(origin.latitude) * Math.PI) / 180);
  return {
    x: (Number(p.longitude) - Number(origin.longitude)) * M_PER_DEG * cos,
    y: (Number(p.latitude) - Number(origin.latitude)) * M_PER_DEG,
  };
}

// A round scale bar near SCALE_PX long: 1, 2 or 5 times a power of ten metres.
export function niceScale(mPerPx) {
  const target = mPerPx * SCALE_PX;
  const pow = 10 ** Math.floor(Math.log10(target));
  const best = [1, 2, 5, 10].map((f) => f * pow)
    .reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a));
  return { metres: best, px: best / mPerPx, label: metresText(best) };
}

// Where the distance label goes: beside the line's middle, on its upper side; a steep line
// gets the label to its side (anchored away from the line) so the text never crosses it.
export function lineLabel(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len;
  let ny = dx / len;
  if (ny > 0 || (ny === 0 && nx < 0)) {
    nx = -nx;
    ny = -ny;
  }
  const side = Math.abs(nx) > 0.5;
  let anchor = "middle";
  if (side) anchor = nx > 0 ? "start" : "end";
  return {
    x: (a.x + b.x) / 2 + nx * LABEL_GAP,
    y: (a.y + b.y) / 2 + ny * LABEL_GAP + (side ? 4 : 0),
    anchor,
  };
}

// Pin labels sit on the side away from the other pin and away from the box's edge.
const labelSide = (pin, other, width) => {
  if (other) return other.x > pin.x ? "left" : "right";
  return pin.x > width - PAD.x - 10 ? "left" : "right";
};

const distanceOf = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// spot: { latitude, longitude, accuracyM }; from: the saved spot or null; checkIns: points;
// distance: the metres printed on the line (worked out when not given).
// -> { mPerPx, spot, from, checkIns, ring, line, scale } in screen pixels.
export function layoutDiagram({
  spot, from = null, checkIns = [], distance = null, width = MAP_W, height = MAP_H,
}) {
  const dots = checkIns.filter(finite);
  const saved = finite(from) ? from : null;
  const local = [spot, saved, ...dots].filter(Boolean).map((p) => toLocal(p, spot));
  const xs = local.map((p) => p.x);
  const ys = local.map((p) => p.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys),
    Math.max(...ys)];
  const innerW = width - 2 * PAD.x;
  const innerH = height - PAD.top - PAD.bottom;
  const mPerPx = Math.max((maxX - minX) / innerW, (maxY - minY) / innerH, MIN_SPAN_M / innerW);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const toScreen = (p) => {
    const m = toLocal(p, spot);
    return { x: width / 2 + (m.x - cx) / mPerPx, y: PAD.top + innerH / 2 - (m.y - cy) / mPerPx };
  };
  const at = toScreen(spot);
  const old = saved ? toScreen(saved) : null;
  const acc = Number(spot.accuracyM);
  return {
    mPerPx,
    spot: { ...at, side: labelSide(at, old, width) },
    from: old ? { ...old, side: labelSide(old, at, width) } : null,
    checkIns: dots.map(toScreen),
    ring: Number.isFinite(acc) && acc > 0
      ? { ...at, r: Math.min(120, Math.max(6, acc / mPerPx)) } : null,
    line: old ? {
      a: old,
      b: at,
      label: lineLabel(old, at),
      text: metresText(distance ?? distanceOf(local[0], local[1])),
    } : null,
    scale: niceScale(mPerPx),
  };
}
