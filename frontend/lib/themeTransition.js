import { flushSync } from "react-dom";

const DURATION_MS = 800;
const EASING = "cubic-bezier(.45,.05,.25,1)";

export function prefersReducedMotion() {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Can the browser do the circular reveal? Needs the View Transitions API and matchMedia
// (jsdom and older browsers have neither), and the person must not ask for less motion.
export function canAnimateTheme() {
  return typeof document !== "undefined"
    && typeof document.startViewTransition === "function"
    && typeof window.matchMedia === "function"
    && !prefersReducedMotion();
}

// Mask keyframes: a soft circle that grows from the centre of the origin element until it
// covers the whole viewport (same maths as the approved prototype).
export function revealKeyframes(rect, viewport) {
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const end = Math.hypot(Math.max(x, viewport.width - x), Math.max(y, viewport.height - y)) * 2.5;
  const size = ["0px 0px", `${end}px ${end}px`];
  const position = [`${x}px ${y}px`, `${x - end / 2}px ${y - end / 2}px`];
  return {
    maskSize: size, maskPosition: position, webkitMaskSize: size, webkitMaskPosition: position,
  };
}

// Applies a theme change; where supported, the new theme is revealed as a circle growing
// from `origin` (the button that was pressed) over 800ms. Otherwise it applies at once.
export function runThemeTransition(apply, origin) {
  if (!origin || !canAnimateTheme()) {
    apply();
    return;
  }
  const rect = origin.getBoundingClientRect();
  const transition = document.startViewTransition(() => flushSync(apply));
  transition.ready.then(() => {
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    document.documentElement.animate(revealKeyframes(rect, viewport), {
      duration: DURATION_MS, easing: EASING, pseudoElement: "::view-transition-new(root)",
    });
  }).catch(() => {}); // a skipped transition still applied the theme
}
