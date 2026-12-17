"use client";

import ListToolbar from "@/components/ListToolbar";
import { BranchSelect } from "@/components/days/DayBits";
import { RANGES } from "@/components/days/dayFormat";

// Search, date range, HQ, day type and the "Only flagged" switch.
export default function ReportsFilters({
  filters, setFilter, branches, dayTypes, t,
}) {
  return (
    <ListToolbar
      search={filters.search}
      onSearch={(v) => setFilter("search", v)}
      searchLabel="Search person"
      placeholder="Search person"
    >
      <select
        className="wk-select wk-toolbar-select"
        aria-label="Dates"
        value={filters.range}
        onChange={(e) => setFilter("range", e.target.value)}
      >
        {RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
      </select>
      <BranchSelect
        branches={branches}
        value={filters.branchId}
        onChange={(v) => setFilter("branchId", v)}
        t={t}
      />
      {dayTypes.length > 0 && (
        <select
          className="wk-select wk-toolbar-select"
          aria-label="Day type"
          value={filters.dayTypeId || ""}
          onChange={(e) => setFilter("dayTypeId", e.target.value ? Number(e.target.value) : "")}
        >
          <option value="">All day types</option>
          {dayTypes.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      )}
      <label className="wk-switch" htmlFor="dr-flagged">
        <input
          id="dr-flagged"
          type="checkbox"
          checked={filters.flagged}
          onChange={(e) => setFilter("flagged", e.target.checked)}
        />
        Only flagged
      </label>
    </ListToolbar>
  );
}
