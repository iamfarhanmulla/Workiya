"use client";

import ListToolbar from "@/components/ListToolbar";
import { BranchSelect } from "@/components/days/DayBits";
import { TABS } from "./reviewModel";

// One chip per status with the API's count (outside the card), as in the design.
export function StatusChips({ tab, counts = {}, onTab }) {
  return (
    <div className="wk-filter-chips" role="group" aria-label="Status">
      {TABS.map((c) => (
        <button
          key={c.key}
          type="button"
          className="wk-filter-chip"
          aria-pressed={tab === c.key}
          onClick={() => onTab(c.key)}
        >
          {c.label}
          <span className="wk-filter-chip-count">{counts[c.key] ?? 0}</span>
        </button>
      ))}
    </div>
  );
}

// Search, HQ, designation and "Only with warnings".
export function ReviewToolbar({
  filters, setFilter, branches, designations, t,
}) {
  return (
    <ListToolbar
      search={filters.search}
      onSearch={(v) => setFilter("search", v)}
      searchLabel="Search person"
      placeholder="Search person"
    >
      <BranchSelect
        branches={branches}
        value={filters.branchId}
        onChange={(v) => setFilter("branchId", v)}
        t={t}
      />
      {designations.length > 0 && (
        <select
          className="wk-select wk-toolbar-select"
          aria-label="Designation"
          value={filters.designationId || ""}
          onChange={(e) => setFilter(
            "designationId",
            e.target.value ? Number(e.target.value) : "",
          )}
        >
          <option value="">All designations</option>
          {designations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      )}
      <span className="wk-spacer" />
      <label className="wk-switch" htmlFor="tpr-warnings">
        <input
          id="tpr-warnings"
          type="checkbox"
          checked={filters.onlyWarnings}
          onChange={(e) => setFilter("onlyWarnings", e.target.checked)}
        />
        Only with warnings
      </label>
    </ListToolbar>
  );
}
