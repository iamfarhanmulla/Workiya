"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/apiClient";

// Clients per type for the tab counts; reloads with the list (version).
// companyId: the company a SUPER_ADMIN chose (null for other roles).
export function useTypeCounts(version, enabled, companyId = null) {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    api.get("/accounts/type-counts", { params: companyId ? { companyId } : {} })
      .then((res) => {
        const rows = res.data?.data?.byType || [];
        if (active) setCounts(Object.fromEntries(rows.map((r) => [r.clientTypeId, r.total])));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [version, enabled, companyId]);
  return counts;
}

// One tab per client type (Doctors / Chemists / Stockists …) with its count.
export default function ClientTabs({
  types, selectedId, counts, onSelect,
}) {
  return (
    <div className="wk-tabs" role="tablist" aria-label="Client types" style={{ marginBottom: 14 }}>
      {types.map((t) => {
        const on = t.id === selectedId;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            className="wk-tab"
            aria-selected={on}
            onClick={() => onSelect(t.id)}
          >
            {t.plural}
            <span className={`wk-count${on ? " wk-count--primary" : ""}`}>
              {Number(counts[t.id] || 0).toLocaleString("en-IN")}
            </span>
          </button>
        );
      })}
    </div>
  );
}
