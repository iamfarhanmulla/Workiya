"use client";

import ListToolbar from "@/components/ListToolbar";
import { CHIPS } from "./teamTodayModel";

// Status chips with counts (outside the card), as in the design. chips: those to show.
export function StatusChips({
  chip, counts, onChip, chips = CHIPS,
}) {
  return (
    <div className="wk-filter-chips" role="group" aria-label="Status">
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          className="wk-filter-chip"
          aria-pressed={chip === c.key}
          onClick={() => onChip(c.key)}
        >
          {c.label}
          <span className="wk-filter-chip-count">{counts[c.key] ?? 0}</span>
        </button>
      ))}
    </div>
  );
}

// Search by name or place, and a designation filter. filters: { search, designation }.
export function TeamToolbar({ filters, setFilter, designations }) {
  return (
    <ListToolbar
      search={filters.search}
      onSearch={(v) => setFilter("search", v)}
      searchLabel="Search name or area"
      placeholder="Search name or area"
      filters={designations.length ? [{
        key: "designation",
        label: "Designation",
        allLabel: "All designations",
        value: filters.designation || "All",
        onChange: (v) => setFilter("designation", v === "All" ? "" : v),
        options: designations.map((d) => ({ value: d, label: d })),
      }] : []}
    >
      <span className="wk-spacer" />
      <span className="wk-muted wk-tt-sorted">Sorted: needs attention first</span>
    </ListToolbar>
  );
}
