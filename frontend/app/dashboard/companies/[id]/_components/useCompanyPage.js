"use client";

import { useCallback, useEffect, useState } from "react";
import { api, getErrorMessage } from "@/lib/apiClient";

// GET /companies/:id/overview: { company, stats, roles, seats, checklist }.
export default function useCompanyPage(id) {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState({ key: null, data: null, error: "" });
  const key = `${id}:${version}`;
  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    api.get(`/companies/${id}/overview`)
      .then((res) => active && setResult({ key, data: res.data.data, error: "" }))
      .catch((err) => active && setResult({
        key, data: null, error: getErrorMessage(err, "Could not load the company."),
      }));
    return () => {
      active = false;
    };
  }, [id, key]);
  const mine = result.key === key ? result : { data: null, error: "" };
  return {
    ...mine,
    loading: !mine.data && !mine.error,
    reload: useCallback(() => setVersion((v) => v + 1), []),
  };
}
