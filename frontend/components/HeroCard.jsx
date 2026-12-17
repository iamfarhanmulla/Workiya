"use client";

import Icon from "@/components/Icon";
import { barHeights } from "@/components/Bars";
import ChartTip, { boxClass, markClass } from "@/components/charts/ChartTip";
import useChartTip from "@/components/charts/useChartTip";

const clamp = (n) => Math.min(100, Math.max(0, Number(n) || 0));
const fmt = (n) => (typeof n === "number" ? n.toLocaleString("en-IN") : n);

function Goal({ goal }) {
  return (
    <div className="wk-goal">
      <div className="wk-goal-row">
        <span>{goal.label}</span>
        {goal.right && <span>{goal.right}</span>}
      </div>
      <div
        className="wk-goal-bar"
        role="img"
        aria-label={goal.ariaLabel || `${clamp(goal.pct)}% of the goal reached`}
      >
        <i className="wk-goal-fill" style={{ width: `${clamp(goal.pct)}%` }} />
        {goal.marker != null && (
          <u className="wk-goal-mark" style={{ left: `${clamp(goal.marker)}%` }} />
        )}
      </div>
      {(goal.footLeft || goal.footRight) && (
        <div className="wk-goal-row">
          <span>{goal.footLeft}</span>
          <span>{goal.footRight}</span>
        </div>
      )}
    </div>
  );
}

// What a bar's tooltip says. unit: what the value counts ("visits completed").
function barTip(bar, unit) {
  return {
    title: bar.title || bar.label,
    rows: [{ value: fmt(bar.value), label: unit, color: "var(--accent)" }],
    note: bar.note,
  };
}

// The last bar is "now" (striped accent). Heights are relative to the largest value.
// Hovering a bar lifts it and shows its value (also printed under each bar).
function HeroBars({ bars, unit }) {
  const { setBox, ...chart } = useChartTip();
  const heights = barHeights(bars.map((b) => b.value));
  return (
    <div className={boxClass("wk-hbars", chart.active)} ref={setBox}>
      {bars.map((b, i) => (
        <div
          key={b.label}
          className={markClass(
            `wk-hbar${i === bars.length - 1 ? " wk-hbar--now" : ""}`,
            b.label,
            chart.active,
          )}
          {...chart.mark(b.label, barTip(b, unit))}
        >
          <i
            data-tip-anchor=""
            style={{ height: `${Math.round(heights[i] * 0.92)}px` }}
            aria-hidden="true"
          />
          <b>{fmt(b.value)}</b>
          <small>{b.label}</small>
        </div>
      ))}
      <ChartTip tip={chart.tip} />
    </div>
  );
}

// The dark headline card (prototype .hero): label, big value with an optional change pill,
// a comparison line, an optional goal bar with a marker and optional bars (last = now).
// delta: { value, dir: "up" | "down" }; goal: { label, pct, marker?, right?, footLeft?,
// footRight?, ariaLabel? }; bars: [{ label, value, title?, note? }]; barsUnit: what a bar
// counts, for its tooltip; action: a node for the top right.
export default function HeroCard({
  label, period, value, unit, delta, compare, goal, bars, barsUnit = "", action, className = "",
}) {
  return (
    <section className={`wk-hero${className ? ` ${className}` : ""}`}>
      <div className="wk-hero-hd">
        <h2 className="wk-hero-label">
          <b>{label}</b>
          {period && <span>{` · ${period}`}</span>}
        </h2>
        {action}
      </div>
      <div className="wk-hero-big">
        <span>{fmt(value)}</span>
        {unit && <small>{unit}</small>}
        {delta && (
          <span className={`wk-hero-delta${delta.dir === "down" ? " wk-hero-delta--down" : ""}`}>
            <Icon name={delta.dir === "down" ? "arrow_downward" : "arrow_upward"} size={12} />
            {delta.value}
          </span>
        )}
      </div>
      {compare && <p className="wk-hero-vs">{compare}</p>}
      {goal && <Goal goal={goal} />}
      {bars?.length > 0 && <HeroBars bars={bars} unit={barsUnit} />}
    </section>
  );
}
