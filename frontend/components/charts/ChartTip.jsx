// The floating readout for a hovered chart mark: the value leads, its label follows, keyed
// with a short line in the series colour. It is visual only (aria-hidden): focusable marks
// carry the same words in their aria-label (tipText), and every chart keeps its numbers
// readable without hovering.

// The tooltip's words as one sentence, for a focusable mark's aria-label.
export function tipText({ title, rows = [], note }) {
  const values = rows.map((r) => [r.value, r.label].filter(Boolean).join(" ")).join(", ");
  return [title, values].filter(Boolean).join(": ") + (note ? `. ${note}` : "");
}

// Class list for a mark (wk-tip-mark, plus is-active for the hovered one).
export function markClass(base, key, active) {
  return `${base ? `${base} ` : ""}wk-tip-mark${key === active ? " is-active" : ""}`;
}

// Class list for the chart box: has-active fades the other marks while one is hovered.
export function boxClass(base, active) {
  return `${base ? `${base} ` : ""}wk-tipbox${active != null ? " has-active" : ""}`;
}

export default function ChartTip({ tip }) {
  if (!tip) return null;
  const { title, rows = [], note } = tip.content;
  const classes = ["wk-tip", `wk-tip--${tip.side}`, tip.below ? "wk-tip--below" : ""]
    .filter(Boolean).join(" ");
  return (
    <div className={classes} style={{ left: tip.x, top: tip.y }} aria-hidden="true">
      {title && <div className="wk-tip-title">{title}</div>}
      {rows.map((row) => (
        <div key={`${row.label}-${row.value}`} className="wk-tip-row">
          {row.color && <i className="wk-tip-key" style={{ background: row.color }} />}
          <b>{row.value}</b>
          {row.label && <span>{row.label}</span>}
        </div>
      ))}
      {note && <div className="wk-tip-note">{note}</div>}
    </div>
  );
}
