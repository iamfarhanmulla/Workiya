"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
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

// One ring segment per plan, a small gap between them, starting at 12 o'clock.
function Donut({ parts, total }) {
  const rings = segments(parts, total);
  const label = parts.map((p) => `${p.name} ${p.count}`).join(", ");
  return (
    <div className="wk-pd-donut">
      <svg viewBox="0 0 200 200" role="img" aria-label={`Companies by plan: ${label}`}>
        {parts.map((p, i) => (
          <circle
            key={p.name}
            cx="100"
            cy="100"
            r={R}
            className={`wk-pd-slot-${slotOf(i)}`}
            strokeDasharray={`${rings[i].length} ${CIRCUMFERENCE}`}
            strokeDashoffset={-rings[i].start}
          />
        ))}
      </svg>
      <div className="wk-pd-donut-ct" aria-hidden="true">
        <div>
          <b>{total}</b>
          <small>{total === 1 ? "company" : "companies"}</small>
        </div>
      </div>
    </div>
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
        {parts.length === 0 ? (
          <p className="wk-muted">No companies yet.</p>
        ) : (
          <>
            <Donut parts={parts} total={companies.length} />
            <ul className="wk-pd-legend">
              {parts.map((p, i) => (
                <li key={p.name} className="wk-li">
                  <i className={`wk-pd-swatch wk-pd-slot-${slotOf(i)}`} aria-hidden="true" />
                  <span className="wk-li-main">{p.name}</span>
                  <span className="wk-muted">{`${p.count} co.`}</span>
                  <b>{`${p.share}%`}</b>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
