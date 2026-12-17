"use client";

import StatTile from "@/components/StatTile";
import { Meter } from "@/components/DataStates";
import { barHeights } from "@/components/Bars";
import ChartTip, { boxClass, markClass } from "@/components/charts/ChartTip";
import useChartTip from "@/components/charts/useChartTip";
import { shortDay } from "@/lib/months";
import { completionTone } from "../dashboardStats";

// Icon tile tints (StatTile iconTone).
const TILE = Object.freeze({ coverage: "gr", trend: "bl" });

const sum = (weeks, key) => weeks.reduce((total, w) => total + (w[key] || 0), 0);

// What a week's tooltip says.
function pairTip(week) {
  return {
    title: `Week of ${shortDay(week.weekStart)}`,
    rows: [
      { value: String(week.completed), label: "completed", color: "var(--data-1)" },
      { value: String(week.missed), label: "missed", color: "var(--data-orange)" },
    ],
  };
}

// Completed (accent) and missed (orange) side by side for each week, oldest first.
// Decorative (the card states the numbers); hovering a week shows its two counts.
function WeekPairs({ weeks }) {
  const { setBox, ...chart } = useChartTip();
  const heights = barHeights(weeks.flatMap((w) => [w.completed, w.missed]), 4);
  return (
    <div className={boxClass("wk-stat-viz", chart.active)} ref={setBox}>
      <div className="wk-sd-pairs" aria-hidden="true">
        {weeks.map((w, i) => (
          <span
            key={w.weekStart}
            className={markClass("wk-sd-pair", w.weekStart, chart.active)}
            {...chart.mark(w.weekStart, pairTip(w))}
          >
            <i style={{ height: `${heights[i * 2]}%` }} />
            <i className="wk-sd-pair-missed" style={{ height: `${heights[i * 2 + 1]}%` }} />
          </span>
        ))}
      </div>
      <ChartTip tip={chart.tip} />
    </div>
  );
}

function CoverageTile({ coverage, plural }) {
  const totals = coverage?.totals || {};
  const pct = totals.coveragePercent;
  if (pct == null) {
    return (
      <StatTile
        icon="track_changes"
        iconTone={TILE.coverage}
        label="Plan coverage"
        value="—"
        note="No plan for this month yet"
      />
    );
  }
  const goal = totals.target || totals.scheduled;
  return (
    <StatTile
      icon="track_changes"
      iconTone={TILE.coverage}
      label="Plan coverage"
      value={(
        <>
          {pct}
          <small>%</small>
        </>
      )}
      delta={{ value: `${totals.completed} of ${goal}`, dir: "flat" }}
      note={`Planned ${plural} done this month`}
    >
      <Meter pct={Math.min(100, pct)} tone={completionTone(pct)} label={`${pct}% plan coverage`} />
    </StatTile>
  );
}

function TrendTile({ trend }) {
  const latest = trend[trend.length - 1] || { completed: 0, missed: 0 };
  const note = `Last ${trend.length} weeks: ${sum(trend, "completed")} completed, `
    + `${sum(trend, "missed")} missed`;
  return (
    <StatTile
      icon="bar_chart"
      iconTone={TILE.trend}
      label="Completed vs missed"
      value={(
        <>
          {latest.completed}
          <small>this week</small>
        </>
      )}
      delta={{ value: `${latest.missed} missed`, dir: latest.missed ? "warn" : "flat" }}
      note={note}
    >
      {trend.length > 0 && <WeekPairs weeks={trend} />}
    </StatTile>
  );
}

function ReportsError({ onRetry }) {
  return (
    <div className="wk-card wk-stat wk-sd-span2">
      <span className="wk-stat-label">Plan coverage and weekly trend</span>
      <span className="wk-stat-note">Couldn&apos;t load reports.</span>
      <button
        type="button"
        className="wk-btn wk-btn--secondary wk-btn--sm wk-sd-retry"
        onClick={onRetry}
      >
        Try again
      </button>
    </div>
  );
}

// The two report cards (REPORTS module): this month's plan coverage and the weekly trend.
export default function ReportTiles({ reports, plural }) {
  if (reports.loading) {
    return [0, 1].map((k) => (
      <div key={k} className="wk-card wk-stat" aria-busy="true" aria-label="Loading">
        <span className="wk-skel" style={{ width: "50%" }} />
        <span className="wk-skel" style={{ width: "35%", height: 28 }} />
      </div>
    ));
  }
  if (reports.failed) return <ReportsError onRetry={reports.reload} />;
  return (
    <>
      <CoverageTile coverage={reports.coverage} plural={plural} />
      <TrendTile trend={reports.trend} />
    </>
  );
}
