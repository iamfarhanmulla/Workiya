"use client";

import { useCallback, useState } from "react";

// How close (px) a mark may sit to its card's side or top before the tooltip flips inward.
const EDGE_X = 96;
const EDGE_Y = 64;

// "start" | "middle" | "end": which way the tooltip hangs from its anchor, so it stays
// inside the card. x, left and right are page coordinates.
export function sideOf(x, left, right) {
  if (x - left < EDGE_X) return "start";
  if (right - x < EDGE_X) return "end";
  return "middle";
}

// A point inside an SVG, in viewBox units, as page coordinates. The SVG must keep its
// aspect ratio (width 100%, height auto), so one scale fits both axes.
export function svgPoint(svg, x, y, viewWidth) {
  const box = svg.getBoundingClientRect();
  const scale = box.width / viewWidth || 1;
  return { x: box.left + x * scale, y: box.top + y * scale };
}

// The top middle of a mark (or of its [data-tip-anchor] child, e.g. the bar inside a
// column), in page coordinates.
function topMiddle(el) {
  const target = el.querySelector?.("[data-tip-anchor]") || el;
  const r = target.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top };
}

// The tooltip's spot relative to the chart box, and which way it hangs.
function placeTip(box, page, card) {
  const b = box.getBoundingClientRect();
  const c = card ? card.getBoundingClientRect() : b;
  return {
    x: page.x - b.left,
    y: page.y - b.top,
    side: sideOf(page.x, c.left, c.right),
    below: page.y - c.top < EDGE_Y,
  };
}

// One tooltip per chart. Spread mark(key, content) onto each mark: hovering it (and, when
// focusable, focusing it) shows its tooltip and makes it the active mark. Pass setBox as
// the ref of the positioned element that holds the chart and <ChartTip tip={tip} />.
// svgAt(x, y, viewWidth) anchors a tooltip at a point of the chart's SVG (viewBox units).
// content: { title, rows: [{ value, label, color? }], note }.
export default function useChartTip() {
  // The chart box, kept in state through a callback ref (setBox).
  const [box, setBox] = useState(null);
  const [tip, setTip] = useState(null);

  const show = useCallback((el, key, content, point) => {
    if (!box || !el) return;
    const page = point ? point(el) : topMiddle(el);
    const card = box.closest?.(".wk-hero, .wk-card") || null;
    setTip({ key, content, ...placeTip(box, page, card) });
  }, [box]);

  const hide = useCallback(() => setTip(null), []);
  const svgAt = useCallback((x, y, viewWidth) => () => {
    const svg = box?.querySelector("svg");
    return svg ? svgPoint(svg, x, y, viewWidth) : { x: 0, y: 0 };
  }, [box]);

  const mark = useCallback((key, content, { focusable = false, point } = {}) => {
    const open = (event) => show(event.currentTarget, key, content, point);
    return {
      onPointerEnter: open,
      onPointerLeave: hide,
      ...(focusable ? { tabIndex: 0, onFocus: open, onBlur: hide } : {}),
    };
  }, [show, hide]);

  return {
    setBox, svgAt, tip, mark, hide, active: tip ? tip.key : null,
  };
}
