"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useCompanyScope } from "@/hooks/companyScope";
import { getSetup, listClientTypes, listDesignations } from "@/lib/companySetup";

// A company's setup: industry, features, modules (keys of what it can use), client types and
// designations. Loaded once and
// shared by every component; reload() after a settings change. Everyone reads their own
// company; a SUPER_ADMIN reads the company they chose (companyId, else the page's company
// scope), and nothing without one.
const EMPTY = Object.freeze({
  status: "idle",
  ownerKey: null,
  industry: null,
  features: Object.freeze({ territory: false, teamLevels: false, categories: false }),
  modules: Object.freeze([]),
  access: null,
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

// ownerKey: whose setup this is ("user:<id>" or "company:<id>"); companyId: sent for a
// SUPER_ADMIN only.
export async function loadCompanySetup(ownerKey, companyId = null) {
  // Another owner's setup must never show under this one, even while loading.
  const base = state.ownerKey === ownerKey ? state : EMPTY;
  setState({ ...base, status: "loading", ownerKey });
  try {
    const [setup, clientTypes, designations] = await Promise.all([
      getSetup(companyId), listClientTypes(companyId), listDesignations(companyId),
    ]);
    if (state.ownerKey !== ownerKey) return;
    setState({
      status: "ready",
      ownerKey,
      industry: setup.industry,
      features: setup.features,
      modules: setup.modules ?? [],
      access: setup.access ?? null,
      industries: setup.industries,
      clientTypes,
      designations,
    });
  } catch {
    if (state.ownerKey === ownerKey) setState({ ...EMPTY, status: "error", ownerKey });
  }
}

// Tests start from a clean cache.
export function resetCompanySetup() {
  setState(EMPTY);
}

function ownerOf(user, companyId) {
  if (!user) return { key: null, companyId: null };
  if (user.roleCode !== "SUPER_ADMIN") return { key: `user:${user.id}`, companyId: null };
  const id = Number(companyId) || null;
  return { key: id ? `company:${id}` : null, companyId: id };
}

export function useCompanySetup(companyId = null) {
  const user = useCurrentUser();
  const scope = useCompanyScope();
  const current = useSyncExternalStore(subscribe, snapshot, snapshot);
  const owner = ownerOf(user, companyId || scope);
  const { key } = owner;
  const sendId = owner.companyId;
  useEffect(() => {
    if (key && (current.ownerKey !== key || current.status === "idle")) {
      loadCompanySetup(key, sendId);
    }
  }, [key, sendId, current.ownerKey, current.status]);
  const reload = useCallback(() => (key ? loadCompanySetup(key, sendId) : null), [key, sendId]);
  const mine = current.ownerKey === key ? current : EMPTY;
  const loading = Boolean(key) && (mine.status === "idle" || mine.status === "loading");
  return { ...mine, loading, reload };
}
