"use client";

import { useMemo, useSyncExternalStore } from "react";
import { NAV_KEY, neighbours, parseNav } from "./reportNav";

const subscribe = () => () => {};

function read() {
  try {
    return window.sessionStorage.getItem(NAV_KEY) || "";
  } catch {
    return "";
  }
}

// Previous / next around report `id` in the list the manager came from (null: not known,
// e.g. the report was opened from a link).
export default function useReportNav(id) {
  const raw = useSyncExternalStore(subscribe, read, () => "");
  return useMemo(() => neighbours(parseNav(raw), id), [raw, id]);
}
