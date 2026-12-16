"use client";

import { useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import { listAuditLog } from "@/lib/auditLog";

// The company's audit log, one page at a time (GET /audit-logs?companyId&page). first keeps
// page 1 for the Overview's recent activity while the Activity tab pages through the rest.
export default function useCompanyActivity(companyId) {
  const [page, setPage] = useState(1);
  const [first, setFirst] = useState(null);
  const [result, setResult] = useState({ key: null, data: null, error: "" });
  const key = `${companyId}:${page}`;
  useEffect(() => {
    let active = true;
    listAuditLog({ companyId, page })
      .then((data) => {
        if (!active) return;
        setResult({ key, data, error: "" });
        if (page === 1) setFirst(data);
      })
      .catch((err) => active && setResult({
        key, data: null, error: getErrorMessage(err, "Could not load the activity."),
      }));
    return () => {
      active = false;
    };
  }, [companyId, page, key]);
  const mine = result.key === key ? result : { data: null, error: "" };
  return {
    page,
    setPage,
    data: mine.data,
    error: mine.error,
    first,
    total: (mine.data || first)?.total,
  };
}
