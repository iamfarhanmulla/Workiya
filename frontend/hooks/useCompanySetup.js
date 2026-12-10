"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { getSetup, listClientTypes, listDesignations } from "@/lib/companySetup";

// The signed-in user's company setup: industry, features, client types and designations.
// Loaded once per user and shared by every component; reload() after a settings change.
const EMPTY = Object.freeze({
  status: "idle",
  ownerId: null,
  industry: null,
  features: Object.freeze({ territory: false, teamLevels: false, categories: false }),
  industries: Object.freeze([]),
  clientTypes: Object.freeze([]),
  designations: Object.freeze([]),
});

let state = EMPTY;
const listeners = new Set();

function setState(next) {
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const snapshot = () => state;

export async function loadCompanySetup(ownerId) {
  setState({ ...state, status: "loading", ownerId });
  try {
    const [setup, clientTypes, designations] = await Promise.all([
      getSetup(), listClientTypes(), listDesignations(),
    ]);
    if (state.ownerId !== ownerId) return;
    setState({
      status: "ready",
      ownerId,
      industry: setup.industry,
      features: setup.features,
      industries: setup.industries,
      clientTypes,
      designations,
    });
  } catch {
    if (state.ownerId === ownerId) setState({ ...EMPTY, status: "error", ownerId });
  }
}

// Tests start from a clean cache.
export function resetCompanySetup() {
  setState(EMPTY);
}

// A SUPER_ADMIN has no company of their own, so nothing is loaded for them.
export function useCompanySetup() {
  const user = useCurrentUser();
  const current = useSyncExternalStore(subscribe, snapshot, snapshot);
  const ownerId = user && user.roleCode !== "SUPER_ADMIN" ? user.id : null;
  useEffect(() => {
    if (ownerId && (current.ownerId !== ownerId || current.status === "idle")) {
      loadCompanySetup(ownerId);
    }
  }, [ownerId, current.ownerId, current.status]);
  const reload = useCallback(() => (ownerId ? loadCompanySetup(ownerId) : null), [ownerId]);
  const mine = current.ownerId === ownerId ? current : EMPTY;
  return { ...mine, loading: mine.status !== "ready" && Boolean(ownerId), reload };
}
