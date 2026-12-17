"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useCurrentUser } from "@/hooks/useCurrentUser";

// For a SUPER_ADMIN: the company the daily report and attendance pages work on. Shared by
// those pages (and kept for this tab in sessionStorage) so going from the list to a report
// and back keeps the choice. Everyone else always works on their own company (null).
const KEY = "wk-days-company";
const EVENT = "wk-days-company";

function read() {
  try {
    return Number(window.sessionStorage.getItem(KEY)) || null;
  } catch {
    return null;
  }
}

function subscribe(listener) {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

export function setDayCompany(id) {
  try {
    if (id) window.sessionStorage.setItem(KEY, String(id));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // Blocked storage: the choice then lasts until the page reloads.
  }
  window.dispatchEvent(new Event(EVENT));
}

export default function useDayCompany() {
  const user = useCurrentUser();
  const isSuper = user?.roleCode === "SUPER_ADMIN";
  const stored = useSyncExternalStore(subscribe, read, () => null);
  const companyId = isSuper ? stored : null;
  const setCompanyId = useCallback((id) => setDayCompany(id), []);
  return {
    isSuper, companyId, setCompanyId, ready: !isSuper || Boolean(companyId),
  };
}
