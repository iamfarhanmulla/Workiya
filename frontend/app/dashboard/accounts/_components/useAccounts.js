"use client";

import {
  useCallback, useEffect, useMemo, useState,
} from "react";
import { api } from "@/lib/apiClient";
import { PAGE_SIZE } from "./accountForm";

const STATUS_PARAM = { active: "true", inactive: "false" };
const SEARCH_DEBOUNCE_MS = 300;

// filters: { clientTypeId, branchId, areaId, categoryId, location }; empty ones are left out.
function buildParams({
  page, search, status, filters,
}) {
  const params = { page, pageSize: PAGE_SIZE };
  if (search.trim()) params.search = search.trim();
  if (STATUS_PARAM[status]) params.isActive = STATUS_PARAM[status];
  Object.entries(filters).forEach(([key, value]) => {
    if (value) params[key] = value;
  });
  return params;
}

// Fetches one page whenever the query or the reload counter changes (search is debounced).
function useAccountsQuery(query, version, onError) {
  const [result, setResult] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const {
    page, search, status, filters,
  } = query;

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = buildParams({
          page, search, status, filters,
        });
        const res = await api.get("/accounts", { params });
        const data = res.data?.data || {};
        if (!cancelled) setResult({ items: data.items || [], total: data.total || 0 });
      } catch {
        if (!cancelled) onError();
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, search ? SEARCH_DEBOUNCE_MS : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // onError is a toast callback re-created on every render; listing it would refetch in a loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see comment above
  }, [page, search, status, filters, version]);

  return { ...result, loading };
}

// GET /accounts with search, status filter and paging. A new search or status goes to page 1.
// clientTypeId: the chosen client type tab (null when the company has no types).
// companyId: the company a SUPER_ADMIN chose (null: all companies, or not a SUPER_ADMIN).
export default function useAccounts(onError, clientTypeId = null, companyId = null) {
  const [query, setQuery] = useState({
    page: 1, search: "", status: "all", filters: {},
  });
  const [version, setVersion] = useState(0);
  const typed = useMemo(() => ({
    ...query, filters: { ...query.filters, clientTypeId, companyId },
  }), [query, clientTypeId, companyId]);
  const { items, total, loading } = useAccountsQuery(typed, version, onError);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const setPage = useCallback((page) => setQuery((q) => ({ ...q, page })), []);
  const setSearch = useCallback((search) => setQuery((q) => ({ ...q, search, page: 1 })), []);
  const setStatus = useCallback((status) => setQuery((q) => ({ ...q, status, page: 1 })), []);
  // Changing the HQ clears the area; changing the type clears the category.
  const setFilter = useCallback((key, value) => setQuery((q) => {
    const filters = { ...q.filters, [key]: value };
    if (key === "branchId") delete filters.areaId;
    if (key === "clientTypeId") delete filters.categoryId;
    return { ...q, filters, page: 1 };
  }), []);

  return {
    items,
    total,
    page: query.page,
    pageSize: PAGE_SIZE,
    setPage,
    search: query.search,
    setSearch,
    status: query.status,
    setStatus,
    filters: query.filters,
    setFilter,
    loading,
    reload,
    version,
  };
}
