"use client";

import { useEffect, useState } from "react";
import { useTerminology } from "@/hooks/useTerminology";
import { useCompanyScope } from "@/hooks/companyScope";
import { listAreas, listBranches } from "@/lib/companySetup";

// companyId: the company a SUPER_ADMIN chose (null for other roles).
function usePlaces(enabled, companyId) {
  const [places, setPlaces] = useState({ branches: [], areas: [] });
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    Promise.all([listBranches(companyId), listAreas(null, companyId)])
      .then(([branches, areas]) => active && setPlaces({ branches, areas }))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled, companyId]);
  return places;
}

function FilterSelect({
  label, value, onChange, all, options,
}) {
  return (
    <select
      className="wk-select wk-toolbar-select"
      aria-label={label}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) || e.target.value : "")}
    >
      <option value="">{all}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

// HQ, area, category and location filters for the Clients list (only what the company uses).
export default function ClientFilters({
  list, categories, territory,
}) {
  const { t } = useTerminology();
  const { branches, areas } = usePlaces(territory, useCompanyScope());
  const { filters, setFilter } = list;
  const shownAreas = filters.branchId
    ? areas.filter((a) => a.branchId === filters.branchId) : areas;
  return (
    <div className="wk-toolbar wk-toolbar--bare" style={{ paddingTop: 0 }}>
      {territory && (
        <>
          <FilterSelect
            label={t("branch.singular")}
            all={`All ${t("branch.plural")}`}
            value={filters.branchId}
            onChange={(v) => setFilter("branchId", v)}
            options={branches.map((b) => ({ value: b.id, label: b.name }))}
          />
          <FilterSelect
            label={t("area.singular")}
            all={`All ${t("area.plural").toLowerCase()}`}
            value={filters.areaId}
            onChange={(v) => setFilter("areaId", v)}
            options={shownAreas.map((a) => ({ value: a.id, label: a.name }))}
          />
        </>
      )}
      {categories.length > 0 && (
        <FilterSelect
          label="Category"
          all="All categories"
          value={filters.categoryId}
          onChange={(v) => setFilter("categoryId", v)}
          options={categories.map((c) => ({ value: c.id, label: c.name }))}
        />
      )}
      <FilterSelect
        label="Location"
        all="Location: any"
        value={filters.location}
        onChange={(v) => setFilter("location", v)}
        options={[
          { value: "tagged", label: "Location tagged" },
          { value: "untagged", label: "Not tagged" },
        ]}
      />
    </div>
  );
}
