"use client";

import { useState } from "react";
import ChartTip, { boxClass, markClass, tipText } from "@/components/charts/ChartTip";
import useChartTip from "@/components/charts/useChartTip";
import { fmt, weekBoxes } from "./platformStats";

const W = 640;
const H = 250;
const PAD = Object.freeze({
  top: 22, right: 4, bottom: 26, left: 44,
});
const INNER_W = W - PAD.left - PAD.right;
const INNER_H = H - PAD.top - PAD.bottom;
const RADIUS = 4;

// A round top for the axis (2, 5 or 10 times a power of ten), so the gridlines read well.
export function niceMax(max) {
  if (max <= 0) return 4;
  const power = 10 ** Math.floor(Math.log10(max));
  const lead = max / power;
  let step = 10;
  if (lead <= 2) step = 2;
  else if (lead <= 5) step = 5;
  return step * power;
}

// A bar standing on the baseline with its top corners rounded (the data end).
function barPath(x, y, width, height) {
  const r = Math.min(RADIUS, height, width / 2);
  const bottom = y + height;
  return `M${x},${bottom} V${y + r} Q${x},${y} ${x + r},${y} H${x + width - r}`
    + ` Q${x + width},${y} ${x + width},${y + r} V${bottom} Z`;
}

function Gridline({ value, y }) {
  return (
    <g>
      <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} className="wk-chart-grid wk-pd-grid" />
      <text x={PAD.left - 10} y={y + 4} className="wk-chart-axis" textAnchor="end">
        {fmt(value)}
      </text>
    </g>
  );
}

// What a week's tooltip says: the total and the change on the week before.
export function weekTip(week, previous, noun) {
  let note = null;
  if (previous && previous.visits > 0) {
    const change = Math.round(((week.visits - previous.visits) / previous.visits) * 100);
    note = `${change > 0 ? "+" : ""}${change}% on ${previous.label}`;
  }
  return {
    title: week.label,
    rows: [{ value: fmt(week.visits), label: noun, color: "var(--data-1)" }],
    note,
  };
}

// One week: the bar, its label and, for the current week only, its value, with a hit
// area on top (the whole column, taller than the bar) that carries the tooltip.
function WeekBar({
  week, index, band, scaleY, now, tip, chart,
}) {
  const barW = Math.min(26, band * 0.55);
  const x = PAD.left + band * index + (band - barW) / 2;
  const top = scaleY(week.visits);
  const height = Math.max(0, PAD.top + INNER_H - top);
  const middle = x + barW / 2;
  return (
    <g>
      {height > 0 && (
        <path
          d={barPath(x, top, barW, height)}
          className={markClass(
            `wk-chart-bar${now ? " wk-pd-bar-now" : ""}`,
            week.label,
            chart.active,
          )}
        />
      )}
      {now && (
        <text x={middle} y={top - 6} className="wk-chart-value" textAnchor="middle">
          {fmt(week.visits)}
        </text>
      )}
      <text x={middle} y={H - 6} className="wk-chart-axis" textAnchor="middle">{week.label}</text>
      <rect
        x={PAD.left + band * index}
        y={PAD.top}
        width={band}
        height={INNER_H}
        className="wk-chart-hit"
        role="img"
        aria-label={tipText(tip)}
        {...chart.mark(week.label, tip, { focusable: true, point: chart.svgAt(middle, top, W) })}
      />
    </g>
  );
}

function Chart({ weeks, noun }) {
  const { setBox, ...chart } = useChartTip();
  const top = niceMax(Math.max(...weeks.map((w) => w.visits)));
  const band = INNER_W / weeks.length;
  const scaleY = (value) => PAD.top + INNER_H - (value / top) * INNER_H;
  const label = `Completed ${noun} per week, last ${weeks.length} weeks`;
  return (
    <div className={boxClass("", chart.active)} ref={setBox}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="wk-chart wk-pd-chart"
        role="group"
        aria-label={label}
      >
        {[0, top / 4, top / 2, (top * 3) / 4, top].map((v) => (
          <Gridline key={v} value={v} y={scaleY(v)} />
        ))}
        {weeks.map((week, i) => (
          <WeekBar
            key={week.label}
            week={week}
            index={i}
            band={band}
            scaleY={scaleY}
            now={i === weeks.length - 1}
            tip={weekTip(week, weeks[i - 1], noun)}
            chart={chart}
          />
        ))}
      </svg>
      <ChartTip tip={chart.tip} />
    </div>
  );
}

function WeeksTable({ weeks, noun }) {
  return (
    <table className="wk-table wk-table--compact">
      <thead>
        <tr>
          <th scope="col">Week</th>
          <th scope="col">{`Completed ${noun}`}</th>
        </tr>
      </thead>
      <tbody>
        {weeks.map((w) => <tr key={w.label}><td>{w.label}</td><td>{fmt(w.visits)}</td></tr>)}
      </tbody>
    </table>
  );
}

// Completed visits per week across every company (one series, so no legend), with the week
// totals above it. t: terminology, for what a visit is called.
export default function WeeklyVisitsChart({ weeks, t }) {
  const [asTable, setAsTable] = useState(false);
  const noun = t("activity.plural").toLowerCase();
  return (
    <section className="wk-card" aria-labelledby="weekly-title">
      <div className="wk-card-hd">
        <div>
          <h2 className="wk-card-title" id="weekly-title">
            {`${t("activity.plural")} per week, all companies`}
          </h2>
          <p className="wk-card-sub">{`Completed, last ${weeks.length} weeks`}</p>
        </div>
        <button type="button" className="wk-link-btn" onClick={() => setAsTable((v) => !v)}>
          {asTable ? "View as chart" : "View as table"}
        </button>
      </div>
      <div className="wk-card-bd">
        <div className="wk-boxes wk-pd-boxes">
          {weekBoxes(weeks).map((box) => (
            <div key={box.label}>
              <small>{box.label}</small>
              <b>{box.value}</b>
            </div>
          ))}
        </div>
        {asTable ? <WeeksTable weeks={weeks} noun={noun} /> : <Chart weeks={weeks} noun={noun} />}
      </div>
    </section>
  );
}
