// Tiny decorative charts for KPI cards. They are aria-hidden: the card states the number.
// tone: "" (accent data colour) | "orange" | "dark". Bars grow in with CSS, which the
// reduced-motion rule (and jsdom) turns off.

const SPARK_W = 200;
const SPARK_H = 50;

export function barHeights(values, min = 6) {
  const max = Math.max(...values, 0);
  return values.map((v) => (max > 0 ? Math.max(min, Math.round((v / max) * 100)) : min));
}

export function MiniBars({ values = [], tone = "" }) {
  if (values.length === 0) return null;
  return (
    <div className={`wk-minibars${tone ? ` wk-minibars--${tone}` : ""}`} aria-hidden="true">
      {barHeights(values).map((h, i) => (
        // Bars have no identity beyond their position.
        // eslint-disable-next-line react/no-array-index-key
        <i key={i} style={{ height: `${h}%` }} />
      ))}
    </div>
  );
}

// Points "x,y x,y ..." for a line across a SPARK_W x SPARK_H box (higher value = higher).
export function sparkPoints(values) {
  if (values.length === 0) return "";
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const step = values.length > 1 ? SPARK_W / (values.length - 1) : 0;
  return values.map((v, i) => {
    const y = SPARK_H - 4 - ((v - min) / span) * (SPARK_H - 10);
    return `${(i * step).toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
}

export function Sparkline({ values = [], tone = "" }) {
  if (values.length < 2) return null;
  const line = sparkPoints(values);
  return (
    <svg
      className={`wk-spark${tone ? ` wk-spark--${tone}` : ""}`}
      viewBox={`0 0 ${SPARK_W} ${SPARK_H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <polygon points={`0,${SPARK_H} ${line} ${SPARK_W},${SPARK_H}`} />
      <polyline points={line} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
