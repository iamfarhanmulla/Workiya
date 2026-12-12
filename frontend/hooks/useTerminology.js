"use client";

import { useCallback, useEffect } from "react";
import { useCompanyScope } from "@/hooks/companyScope";
import { useDispatch, useSelector } from "react-redux";
import { selectAuthStatus, selectUser } from "@/store/authSlice";
import {
  DEFAULT_TERMINOLOGY,
  fetchTerminology,
  selectCompanyTerminology,
  selectCompanyTerminologyStatus,
} from "@/store/settingsSlice";

export function translate(labels, termKey) {
  return labels?.[termKey] || DEFAULT_TERMINOLOGY[termKey] || termKey;
}

// Settings are per company. A SUPER_ADMIN has no company of their own, so they read a
// chosen company's settings (companyId, else the page's company scope) and nothing at all
// until one is known; other roles always read their own company, whatever is passed.
export function useSettingsCompany(companyId) {
  const user = useSelector(selectUser);
  const scope = useCompanyScope();
  const isSuperAdmin = user?.roleCode === "SUPER_ADMIN";
  const chosen = companyId || scope;
  const scopedId = isSuperAdmin && chosen ? Number(chosen) : null;
  return { companyId: scopedId, enabled: !isSuperAdmin || scopedId !== null };
}

// Loads a setting once per session. A signed-out session never fetches, so the
// session-expired flow (clearUser + redirect) cannot trigger a request loop.
export function useLoadOnce(status, load, enabled = true) {
  const authStatus = useSelector(selectAuthStatus);
  const canFetch = enabled && authStatus !== "unauthenticated";
  useEffect(() => {
    if (canFetch && status === "idle") load();
  }, [canFetch, status, load]);
  return { loading: canFetch && (status === "idle" || status === "loading") };
}

// The company's own words (e.g. "HQ" for a branch). companyId: for a SUPER_ADMIN, the company
// whose labels to show (default: the page's company scope).
export function useTerminology(chosenCompanyId = null) {
  const dispatch = useDispatch();
  const { companyId, enabled } = useSettingsCompany(chosenCompanyId);
  const labels = useSelector(selectCompanyTerminology(companyId));
  const status = useSelector(selectCompanyTerminologyStatus(companyId));
  const load = useCallback(() => dispatch(fetchTerminology({ companyId })), [dispatch, companyId]);
  const { loading } = useLoadOnce(status, load, enabled);
  const t = useCallback((termKey) => translate(labels, termKey), [labels]);
  const reload = useCallback(
    () => dispatch(fetchTerminology({ force: true, companyId })),
    [dispatch, companyId],
  );
  return { t, loading, reload };
}
