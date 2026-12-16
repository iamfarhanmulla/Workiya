import Icon from "@/components/Icon";

const TONE_TILE = { danger: "rd", warning: "or" };
const DELTA_ICON = { up: "arrow_upward", down: "arrow_downward" };

// The change pill. With a spoken label, screen readers hear the label instead of the bare value.
function DeltaPill({ delta }) {
  return (
    <span>
      <span className={`wk-delta wk-delta--${delta.dir || "flat"}`}>
        {DELTA_ICON[delta.dir] && <Icon name={DELTA_ICON[delta.dir]} size={13} />}
        <span aria-hidden={delta.label ? "true" : undefined}>{delta.value}</span>
        {delta.label && <span className="wk-sr">{delta.label}</span>}
      </span>
    </span>
  );
}

// A KPI card (prototype .kpi): label with a tinted icon tile, a big value, an optional change
// pill and note, then any extra lines (meter, footnote, tiny chart).
// tone: "danger" | "warning" colours the value; iconTone: acc | or | gr | bl | rd | ok;
// delta: { value, dir: "up" | "down" | "flat" | "warn", label? (spoken text) }.
export default function StatTile({
  icon, label, value, total, tone, iconTone, delta, note, children,
}) {
  const tile = iconTone || TONE_TILE[tone] || "acc";
  return (
    <div className="wk-card wk-stat">
      <span className="wk-stat-label">{label}</span>
      {icon && (
        <span className={`wk-tile wk-tile--${tile}`} aria-hidden="true">
          <Icon name={icon} />
        </span>
      )}
      <span className={`wk-stat-value${tone ? ` wk-stat-value--${tone}` : ""}`}>
        {value}
        {total != null && <small>{`/ ${total}`}</small>}
      </span>
      {delta && <DeltaPill delta={delta} />}
      {note && <span className="wk-stat-note">{note}</span>}
      {children}
    </div>
  );
}
