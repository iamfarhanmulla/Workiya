"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/apiClient";
import { currentMonth } from "@/lib/months";
import { dayRange } from "./dashboardStats";

// The API caps a page at 200 rows; a day with more shows a "first 200" note.
export const TODAY_PAGE_SIZE = 200;
export const REVIEW_PAGE_SIZE = 5;
export const TREND_WEEKS = 8;

// One GET; `data` is the response's data. `loading` is derived from which request last
// finished, so no state is set synchronously inside the effect.
function useApiGet(path, params, enabled) {
  const [token, setToken] = useState(0);
  const [result, setResult] = useState({ key: null, data: null, failed: false });
  const key = JSON.stringify([path, params, token]);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    api.get(path, { params })
      .then((res) => {
        if (!cancelled) setResult({ key, data: res.data?.data ?? null, failed: false });
      })
      .catch(() => {
        if (!cancelled) setResult({ key, data: null, failed: true });
      });
    return () => {
      cancelled = true;
    };
  }, [key, path, params, enabled]);

  return {
    data: result.key === key ? result.data : null,
    failed: result.key === key && result.failed,
    loading: enabled && result.key !== key,
    reload: () => setToken((n) => n + 1),
  };
}

// One page of a paged list: items and the full total.
function usePagedList(path, params, enabled) {
  const { data, ...state } = useApiGet(path, params, enabled);
  return { ...state, items: data?.items || [], total: data?.total || 0 };
}

// Activities due today. Employees only ever get their own (scoped by the API).
export function useTodayActivities() {
  const params = useMemo(() => ({ ...dayRange(), page: 1, pageSize: TODAY_PAGE_SIZE }), []);
  return usePagedList("/activities", params, true);
}

// Newest reports waiting for review; only staff may review, so only staff ask.
export function usePendingReviews(enabled) {
  const params = useMemo(
    () => ({ reviewStatus: "Pending", page: 1, pageSize: REVIEW_PAGE_SIZE }),
    [],
  );
  return usePagedList("/submissions", params, enabled);
}

// This month's plan coverage and the weekly completed/missed trend (REPORTS module).
// Asked only when the company has the module and the person may view reports.
export function useStaffReports(enabled) {
  const coverageParams = useMemo(() => ({ month: currentMonth() }), []);
  const trendParams = useMemo(() => ({ weeks: TREND_WEEKS }), []);
  const coverage = useApiGet("/reports/coverage", coverageParams, enabled);
  const trend = useApiGet("/reports/trend", trendParams, enabled);
  return {
    coverage: coverage.data,
    trend: trend.data || [],
    loading: coverage.loading || trend.loading,
    failed: coverage.failed || trend.failed,
    reload: () => {
      coverage.reload();
      trend.reload();
    },
  };
}
