"use client";

import StatTile from "@/components/StatTile";
import { MiniBars } from "@/components/Bars";
import ChartTip, { boxClass, markClass } from "@/components/charts/ChartTip";
import useChartTip from "@/components/charts/useChartTip";
import { Meter } from "@/components/DataStates";
import { shortDay } from "@/lib/months";
import { trendColumns, trendTotals } from "./trendModel";

const fmt = (n) => Number(n || 0).toLocaleString("en-IN");
// Icon tile tones (StatTile iconTone). Held in constants: the icon-name test scans
// `icon...="x"` props and would take a literal tone for an icon name.
const TILE = { done: "ok", missed: "rd", plain: "gr" };

export function rate(value) {
  return value == null ? "—" : `${value}%`;
}

function tone(value) {
  if (value == null) return undefined;
  if (value >= 80) return "success";
  return value >= 50 ? "warning" : "danger";
}

export function CoverageMeter({ value, showLabel = false }) {
  return (
    <Meter
      pct={Math.min(value || 0, 100)}
      tone={tone(value)}
      label={`Coverage ${rate(value)}`}
      showLabel={showLabel}
    />
  );
}

// One tooltip per week for a KPI's tiny bars. key: "completed" | "missed".
function weekTips(trend, key, color) {
  return trend.map((w) => ({
    title: `Week of ${shortDay(w.weekStart)}`,
    rows: [{ value: fmt(w[key]), label: key, color }],
  }));
}

// The four month KPIs. The tiny bars under Completed and Missed are the weekly trend
// (decorative; the trend card below states the numbers).
export function CoverageKpis({ totals, trend = [] }) {
  return (
    <div className="wk-kpis">
      <StatTile
        icon="flag"
        label="Planned (target)"
        value={fmt(totals.target || totals.scheduled)}
        note={`${fmt(totals.open)} still open`}
      />
      <StatTile
        icon="task_alt"
        iconTone={TILE.done}
        label="Completed"
        value={fmt(totals.completed)}
      >
        <div className="wk-stat-viz">
          <MiniBars
            values={trend.map((w) => w.completed)}
            tips={weekTips(trend, "completed", "var(--data-1)")}
          />
        </div>
      </StatTile>
      <StatTile
        icon="event_busy"
        iconTone={TILE.missed}
        label="Missed"
        value={fmt(totals.missed)}
        tone={totals.missed ? "danger" : undefined}
      >
        <div className="wk-stat-viz">
          <MiniBars
            values={trend.map((w) => w.missed)}
            tone="orange"
            tips={weekTips(trend, "missed", "var(--data-orange)")}
          />
        </div>
      </StatTile>
      <StatTile
        icon="percent"
        iconTone={TILE.plain}
        label="Coverage"
        value={rate(totals.coveragePercent)}
        note={`Approved ${rate(totals.approvalPercent)}`}
      >
        <CoverageMeter value={totals.coveragePercent} />
      </StatTile>
    </div>
  );
}

export function TrendLegend() {
  return (
    <div className="wk-po-legend" aria-hidden="true">
      <span><i className="wk-po-key wk-po-key--done" />Completed</span>
      <span><i className="wk-po-key wk-po-key--missed" />Missed</span>
    </div>
  );
}

function TrendBoxes({ weeks }) {
  const s = trendTotals(weeks);
  return (
    <div className="wk-boxes wk-po-boxes">
      <div><small>This week</small><b>{fmt(s.thisWeek)}</b></div>
      <div><small>{`${weeks.length} weeks`}</small><b>{fmt(s.completed)}</b></div>
      <div><small>Missed</small><b>{fmt(s.missed)}</b></div>
      <div><small>Best week</small><b>{s.best ? shortDay(s.best.weekStart) : "—"}</b></div>
    </div>
  );
}

// The same numbers as a table, for screen readers.
function TrendTable({ weeks }) {
  return (
    <table className="wk-sr">
      <caption>Completed and missed per week</caption>
      <thead>
        <tr>
          <th scope="col">Week of</th>
          <th scope="col">Completed</th>
          <th scope="col">Missed</th>
        </tr>
      </thead>
      <tbody>
        {weeks.map((w) => (
          <tr key={w.weekStart}>
            <th scope="row">{shortDay(w.weekStart)}</th>
            <td>{w.completed}</td>
            <td>{w.missed}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// What a week's tooltip says.
function trendTip(week) {
  return {
    title: `Week of ${shortDay(week.weekStart)}`,
    rows: [
      { value: fmt(week.completed), label: "completed", color: "var(--data-1)" },
      { value: fmt(week.missed), label: "missed", color: "var(--data-orange)" },
    ],
  };
}

// Completed on top of missed per week, scaled to the busiest week; the last week is "now".
// Hovering a week lifts it and shows both counts. noun: what is counted ("visits").
export function TrendBars({ weeks, noun }) {
  const { setBox, ...chart } = useChartTip();
  const cols = trendColumns(weeks);
  return (
    <div className="wk-card-bd wk-po-trend-bd">
      <TrendBoxes weeks={weeks} />
      <div
        className={boxClass("wk-po-trend", chart.active)}
        ref={setBox}
        role="img"
        aria-label={`Completed and missed ${noun} per week`}
      >
        {cols.map(({ week, done, miss }, i) => (
          <div
            key={week.weekStart}
            className={markClass(
              `wk-po-tcol${i === cols.length - 1 ? " is-now" : ""}`,
              week.weekStart,
              chart.active,
            )}
            {...chart.mark(week.weekStart, trendTip(week))}
          >
            <b>{week.completed}</b>
            {/* The tooltip hangs from the top bar: missed sits on top of completed. */}
            <div className="wk-po-tstack">
              {done > 0 && (
                <i
                  className="wk-po-tbar is-done"
                  style={{ height: `${done}%` }}
                  data-tip-anchor={miss > 0 ? undefined : ""}
                />
              )}
              {miss > 0 && (
                <i
                  className="wk-po-tbar is-missed"
                  style={{ height: `${miss}%` }}
                  data-tip-anchor=""
                />
              )}
            </div>
            <small>{shortDay(week.weekStart)}</small>
          </div>
        ))}
        <ChartTip tip={chart.tip} />
      </div>
      <TrendTable weeks={weeks} />
    </div>
  );
}
