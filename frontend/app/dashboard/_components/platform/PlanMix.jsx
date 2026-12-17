"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
import ChartTip, { boxClass, markClass, tipText } from "@/components/charts/ChartTip";
import useChartTip from "@/components/charts/useChartTip";
import { planMix } from "./platformStats";

const R = 80;
const CIRCUMFERENCE = 2 * Math.PI * R;
const GAP = 3;
// Fixed colour slots, in order (wk-pd-slot-1..6 in dash-platform.css). planMix folds extra
// plans into "Other", so there are never more parts than slots.
const slotOf = (index) => index + 1;

// Where each segment starts and how long it is, along the ring.
function segments(parts, total) {
  const lengths = parts.map((p) => (p.count / total) * CIRCUMFERENCE);
  return lengths.map((share, i) => ({
    start: lengths.slice(0, i).reduce((a, b) => a + b, 0),
    length: parts.length > 1 ? Math.max(0.5, share - GAP) : share,
  }));
}

const companyWord = (n) => (n === 1 ? "company" : "companies");

// What a plan's tooltip says.
function planTip(part) {
  return {
    title: part.name,
    rows: [{ value: String(part.count), label: companyWord(part.count) }],
    note: `${part.share}% of all companies`,
  };
}

// The middle of a segment's outer edge, in page coordinates. The ring starts at 12 o'clock
// and runs clockwise (the SVG is turned -90deg in CSS).
function edgePoint(chart, ring) {
  const angle = (ring.start + ring.length / 2) / R;
  const reach = R + 13;
  return chart.svgAt(100 + reach * Math.sin(angle), 100 - reach * Math.cos(angle), 200);
}

// One ring segment per plan, a small gap between them, starting at 12 o'clock. Hovering
// or focusing a segment (or its legend row) lifts it, names it in the middle and shows its
// share.
function Donut({
  parts, total, rings, chart, setBox,
}) {
  const label = parts.map((p) => `${p.name} ${p.count}`).join(", ");
  const hovered = parts.find((p) => p.name === chart.active);
  return (
    <div className={boxClass("wk-pd-donut", chart.active)} ref={setBox}>
      <svg viewBox="0 0 200 200" role="group" aria-label={`Companies by plan: ${label}`}>
        {parts.map((p, i) => (
          <circle
            key={p.name}
            cx="100"
            cy="100"
            r={R}
            className={markClass(`wk-pd-slot-${slotOf(i)}`, p.name, chart.active)}
            strokeDasharray={`${rings[i].length} ${CIRCUMFERENCE}`}
            strokeDashoffset={-rings[i].start}
            role="img"
            aria-label={tipText(planTip(p))}
            {...chart.mark(p.name, planTip(p), {
              focusable: true, point: edgePoint(chart, rings[i]),
            })}
          />
        ))}
      </svg>
      <div className="wk-pd-donut-ct" aria-hidden="true">
        <div>
          <b>{hovered ? hovered.count : total}</b>
          <small>{hovered ? hovered.name : companyWord(total)}</small>
        </div>
      </div>
      <ChartTip tip={chart.tip} />
    </div>
  );
}

function Legend({ parts, rings, chart }) {
  return (
    <ul className="wk-pd-legend">
      {parts.map((p, i) => (
        <li
          key={p.name}
          className={markClass("wk-li wk-pd-legend-row", p.name, chart.active)}
          {...chart.mark(p.name, planTip(p), { point: edgePoint(chart, rings[i]) })}
        >
          <i className={`wk-pd-swatch wk-pd-slot-${slotOf(i)}`} aria-hidden="true" />
          <span className="wk-li-main">{p.name}</span>
          <span className="wk-muted">{`${p.count} co.`}</span>
          <b>{`${p.share}%`}</b>
        </li>
      ))}
    </ul>
  );
}

function PlanChart({ parts, total }) {
  const { setBox, ...chart } = useChartTip();
  const rings = segments(parts, total);
  return (
    <>
      <Donut parts={parts} total={total} rings={rings} chart={chart} setBox={setBox} />
      <Legend parts={parts} rings={rings} chart={chart} />
    </>
  );
}

// How the companies split across plans (counts from GET /companies).
export default function PlanMix({ companies }) {
  const parts = planMix(companies);
  return (
    <section className="wk-card" aria-labelledby="plan-mix-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="plan-mix-title">Companies by plan</h2>
          <p className="wk-card-sub">Share of all companies</p>
        </div>
        <Link className="wk-lnk" href="/dashboard/plans">
          Plans
          <Icon name="arrow_forward" size={16} />
        </Link>
      </div>
      <div className="wk-card-bd">
        {parts.length === 0
          ? <p className="wk-muted">No companies yet.</p>
          : <PlanChart parts={parts} total={companies.length} />}
      </div>
    </section>
  );
}
