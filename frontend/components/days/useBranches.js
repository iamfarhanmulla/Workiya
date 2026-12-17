"use client";

import { useEffect, useState } from "react";
import { listBranches } from "@/lib/companySetup";

// The company's HQs / branches for a filter, or [] when it has none or may not read them.
export default function useBranches(ready, companyId) {
  const [result, setResult] = useState({ key: null, branches: [] });
  const key = ready ? String(companyId || "own") : null;
  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    listBranches(companyId)
      .then((branches) => active && setResult({ key, branches: branches || [] }))
      .catch(() => active && setResult({ key, branches: [] }));
    return () => {
      active = false;
    };
  }, [key, companyId]);
  return result.key === key ? result.branches : [];
}
