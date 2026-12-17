"use client";

import { barHeights } from "@/components/Bars";
import ChartTip, { boxClass, markClass } from "@/components/charts/ChartTip";
import useChartTip from "@/components/charts/useChartTip";
import { WORKDAY, expectedShare, hourlyCompletions } from "../dashboardStats";

const range = `${WORKDAY.start}:00–${WORKDAY.end}:00`;

// What an hour's tooltip says.
function hourTip(bar, plural) {
  return {
    title: bar.now ? `${bar.label} · now` : bar.label,
    rows: [{ value: String(bar.value), label: `${plural} completed`, color: "var(--accent)" }],
  };
}

// Completions per hour today; the current hour's bar is striped. Hovering a bar lifts it
// and shows its hour and count.
function HourBars({ bars, plural }) {
  const { setBox, ...chart } = useChartTip();
  const heights = barHeights(bars.map((b) => b.value));
  return (
    <div
      className={boxClass("wk-hbars wk-sd-hbars", chart.active)}
      ref={setBox}
      role="group"
      aria-label={`${plural} completed per hour`}
    >
      {bars.map((b, i) => (
        <div
          key={b.label}
          className={markClass(`wk-hbar${b.now ? " wk-hbar--now" : ""}`, b.label, chart.active)}
          {...chart.mark(b.label, hourTip(b, plural))}
        >
          <i
            data-tip-anchor=""
            style={{ height: `${Math.round(heights[i] * 0.92)}px` }}
            aria-hidden="true"
          />
          <b>{b.value}</b>
          <small>
            {/* Ten bars share a narrow card, so the label shows the hour only. */}
            <span aria-hidden="true">{b.label.split(" ")[0]}</span>
            <span className="wk-sr">{` ${b.label}`}</span>
            {b.now && <span className="wk-sr"> (now)</span>}
          </small>
        </div>
      ))}
      <ChartTip tip={chart.tip} />
    </div>
  );
}

// Today's plan against the clock: the fill is the share done, the white marker the share of
// the working day that has passed (where an even pace would be by now).
function PlanGoal({
  planned, completion, expected, plural,
}) {
  return (
    <div className="wk-goal">
      <div className="wk-goal-row">
        <span>
          <b>{"Today's plan "}</b>
          {`${planned} ${plural}`}
        </span>
        <span>{`${completion}% done`}</span>
      </div>
      <div
        className="wk-goal-bar"
        role="img"
        aria-label={`${completion}% done; ${expected}% of the working day has passed`}
      >
        <i className="wk-goal-fill" style={{ width: `${completion}%` }} />
        <u className="wk-goal-mark" style={{ left: `${expected}%` }} />
      </div>
      <div className="wk-goal-row">
        <span>
          {"Working day "}
          <b>{range}</b>
        </span>
        <span>
          {"Expected by now "}
          <b>{`${expected}%`}</b>
        </span>
      </div>
    </div>
  );
}

function compareLine(stats, people, plural) {
  const { byStatus } = stats;
  const toDo = byStatus.Pending + byStatus.InProgress;
  const missed = byStatus.Missed ? ` · ${byStatus.Missed} missed` : "";
  const who = `${people} ${people === 1 ? "person has" : "people have"} ${plural} today`;
  return `${who} · ${toDo} still to do${missed}`;
}

// The dark headline card: today's completed of planned, a goal bar against the clock and
// completions per hour. label: e.g. "Team visits".
export default function StaffHero({
  label, stats, items, people, plural, now = new Date(),
}) {
  const bars = hourlyCompletions(items, now);
  const expected = expectedShare(now);
  return (
    <section className="wk-hero wk-sd-hero" aria-label={`${label} today`}>
      <div className="wk-hero-hd">
        <h2 className="wk-hero-label">
          <b>{label}</b>
          <span> · today</span>
        </h2>
      </div>
      <div className="wk-hero-big">
        <span>{stats.byStatus.Completed}</span>
        <small>{`of ${stats.planned} planned`}</small>
        <span className="wk-hero-delta">{`${stats.completion}%`}</span>
      </div>
      <p className="wk-hero-vs">{compareLine(stats, people, plural)}</p>
      <PlanGoal
        planned={stats.planned}
        completion={stats.completion}
        expected={expected}
        plural={plural}
      />
      {bars.length > 0 && <HourBars bars={bars} plural={plural} />}
    </section>
  );
}
