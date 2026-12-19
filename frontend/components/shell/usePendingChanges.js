"use client";

import { useEffect, useState } from "react";
import { CHANGED_EVENT, countPending } from "@/lib/clientChanges";

const REFRESH_MS = 120000;

// How many client change requests wait for the signed-in approver (the menu badge). Loads
// again after a decision (CHANGED_EVENT) and every two minutes; 0 when disabled or failing.
export default function usePendingChanges(enabled) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    const load = () => countPending()
      .then((data) => active && setCount(Number(data?.pending) || 0))
      .catch(() => {});
    load();
    const timer = setInterval(load, REFRESH_MS);
    window.addEventListener(CHANGED_EVENT, load);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener(CHANGED_EVENT, load);
    };
  }, [enabled]);
  return enabled ? count : 0;
}
