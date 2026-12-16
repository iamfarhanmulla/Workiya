import Icon from "@/components/Icon";
import { barHeights } from "@/components/Bars";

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

// The last bar is "now" (striped accent). Heights are relative to the largest value.
function HeroBars({ bars }) {
  const heights = barHeights(bars.map((b) => b.value));
  return (
    <div className="wk-hbars">
      {bars.map((b, i) => (
        <div key={b.label} className={`wk-hbar${i === bars.length - 1 ? " wk-hbar--now" : ""}`}>
          <i style={{ height: `${Math.round(heights[i] * 0.92)}px` }} aria-hidden="true" />
          <b>{fmt(b.value)}</b>
          <small>{b.label}</small>
        </div>
      ))}
    </div>
  );
}

// The dark headline card (prototype .hero): label, big value with an optional change pill,
// a comparison line, an optional goal bar with a marker and optional bars (last = now).
// delta: { value, dir: "up" | "down" }; goal: { label, pct, marker?, right?, footLeft?,
// footRight?, ariaLabel? }; bars: [{ label, value }]; action: a node for the top right.
export default function HeroCard({
  label, period, value, unit, delta, compare, goal, bars, action, className = "",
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
      {bars?.length > 0 && <HeroBars bars={bars} />}
    </section>
  );
}
