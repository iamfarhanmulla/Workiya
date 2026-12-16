"use client";

import { useCallback, useSyncExternalStore } from "react";

const hasMatchMedia = () => typeof window !== "undefined"
  && typeof window.matchMedia === "function";

// True while the CSS media query matches. False on the server and where matchMedia is
// missing (jsdom), so the first render always matches the server HTML.
export default function useMediaQuery(query) {
  const subscribe = useCallback((onChange) => {
    if (!hasMatchMedia()) return () => {};
    const list = window.matchMedia(query);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }, [query]);
  const read = () => hasMatchMedia() && window.matchMedia(query).matches;
  return useSyncExternalStore(subscribe, read, () => false);
}
