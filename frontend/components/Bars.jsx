"use client";

import ChartTip, { boxClass, markClass } from "@/components/charts/ChartTip";
import useChartTip from "@/components/charts/useChartTip";

// Tiny decorative charts for KPI cards. They are aria-hidden: the card states the number.
// tone: "" (accent data colour) | "orange" | "dark". Bars grow in with CSS, which the
// reduced-motion rule (and jsdom) turns off.

const SPARK_W = 200;
const SPARK_H = 50;

export function barHeights(values, min = 6) {
  const max = Math.max(...values, 0);
  return values.map((v) => (max > 0 ? Math.max(min, Math.round((v / max) * 100)) : min));
}

// Bars with a tooltip each (tips[i] for values[i]): every bar sits in a full-height hit area.
function HoverBars({ values, tips, className }) {
  const { setBox, ...chart } = useChartTip();
  return (
    <div className={boxClass(`${className} wk-minibars--tips`, chart.active)} ref={setBox}>
      {barHeights(values).map((h, i) => (
        <span
          // Bars have no identity beyond their position.
          // eslint-disable-next-line react/no-array-index-key
          key={i}
          className={markClass("", i, chart.active)}
          {...chart.mark(i, tips[i])}
        >
          <i data-tip-anchor="" style={{ height: `${h}%` }} aria-hidden="true" />
        </span>
      ))}
      <ChartTip tip={chart.tip} />
    </div>
  );
}

// tips (optional): one tooltip content per value ({ title, rows, note }).
export function MiniBars({ values = [], tone = "", tips }) {
  if (values.length === 0) return null;
  const className = `wk-minibars${tone ? ` wk-minibars--${tone}` : ""}`;
  if (tips?.length === values.length) {
    return <HoverBars values={values} tips={tips} className={className} />;
  }
  return (
    <div className={className} aria-hidden="true">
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
