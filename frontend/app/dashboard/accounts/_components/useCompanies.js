"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/apiClient";

// Only SUPER_ADMIN may list companies; other roles file accounts under their own company.
export default function useCompanies(enabled) {
  const [companies, setCompanies] = useState([]);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    api.get("/companies")
      .then((res) => {
        if (!cancelled && res.data?.success) setCompanies(res.data.data || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return companies;
}
