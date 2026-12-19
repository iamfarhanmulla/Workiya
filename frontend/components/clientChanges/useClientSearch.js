"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/apiClient";

export const SEARCH_DELAY_MS = 300;
const SHOWN = 15;

// Searches the clients the person can see (GET /accounts, listed ones and their own waiting
// ones) after a pause in typing. Returns { items, total, searched, loading } for the text;
// nothing is asked for an empty text. listStatus: e.g. "LISTED" to leave waiting ones out.
export default function useClientSearch(text, { listStatus } = {}) {
  const query = text.trim();
  const [result, setResult] = useState({ query: null, items: [], total: 0 });
  useEffect(() => {
    if (!query) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      const params = { search: query, page: 1, pageSize: SHOWN };
      if (listStatus) params.listStatus = listStatus;
      api.get("/accounts", { params })
        .then((res) => {
          const data = res.data?.data || {};
          if (active) setResult({ query, items: data.items || [], total: data.total || 0 });
        })
        .catch(() => active && setResult({ query, items: [], total: 0 }));
    }, SEARCH_DELAY_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, listStatus]);
  const fresh = Boolean(query) && result.query === query;
  return {
    items: fresh ? result.items : [],
    total: fresh ? result.total : 0,
    searched: fresh,
    loading: Boolean(query) && !fresh,
  };
}
