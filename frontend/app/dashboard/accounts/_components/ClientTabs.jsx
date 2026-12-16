"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/apiClient";
import Tabs from "@/components/Tabs";
import { typeIcon } from "./clientTypeLook";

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

export const CLIENT_TABS_ID = "client-type";

// One tab per client type (Doctors / Chemists / Stockists …) with its icon and count.
// Pair with tabPanelProps(CLIENT_TABS_ID, selectedId) on the list below the tabs.
export default function ClientTabs({
  types, selectedId, counts, onSelect,
}) {
  const items = types.map((t) => ({
    key: t.id,
    label: t.plural,
    icon: typeIcon(t),
    count: Number(counts[t.id] || 0).toLocaleString("en-IN"),
  }));
  return (
    <Tabs
      items={items}
      active={selectedId}
      onChange={onSelect}
      label="Client types"
      idPrefix={CLIENT_TABS_ID}
    />
  );
}
