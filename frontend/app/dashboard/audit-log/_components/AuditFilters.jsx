"use client";

import Icon from "@/components/Icon";
import ListToolbar from "@/components/ListToolbar";
import { RANGES } from "@/lib/auditLog";
import { CATEGORY_LOOKS } from "./auditLook";

// Events grouped by category; a category's first choice picks the whole group.
function EventSelect({ categories, value, onChange }) {
  return (
    <select
      className="wk-select wk-toolbar-select"
      aria-label="Event filter"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">All events</option>
      {categories.map((c) => (
        <optgroup key={c.key} label={c.label}>
          <option value={`CATEGORY:${c.key}`}>{`All ${c.label.toLowerCase()}`}</option>
          {c.events.map((e) => <option key={e} value={`EVENT:${e}`}>{e}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

// One chip per area (prototype .chips): the same filter as the event list's group choices.
export function AreaChips({ categories, value, onChange }) {
  if (categories.length === 0) return null;
  const chips = [
    { key: "", label: "All" },
    ...categories.map((c) => ({
      key: `CATEGORY:${c.key}`, label: c.label, icon: CATEGORY_LOOKS[c.key]?.icon,
    })),
  ];
  return (
    <div className="wk-filter-chips wk-ctl-chips" role="group" aria-label="Area">
      {chips.map((c) => (
        <button
          key={c.key || "all"}
          type="button"
          className="wk-filter-chip"
          aria-pressed={value === c.key}
          onClick={() => onChange(c.key)}
        >
          {c.icon && <Icon name={c.icon} size={16} />}
          {c.label}
        </button>
      ))}
    </div>
  );
}

// Search, company, time and event filters above the list.
export default function AuditFilters({ log }) {
  const { filters, setFilter, choices } = log;
  const ranges = RANGES.filter((r) => r.value !== "all");
  return (
    <ListToolbar
      search={filters.search}
      onSearch={setFilter("search")}
      searchLabel="Search the audit log"
      placeholder="Person, record id, IP or event…"
      filters={[
        {
          key: "company",
          label: "Company filter",
          allLabel: "All companies",
          value: filters.companyId || "All",
          onChange: (v) => setFilter("companyId")(v === "All" ? "" : v),
          options: choices.companies.map((c) => ({ value: String(c.Id), label: c.Name })),
        },
        {
          key: "range",
          label: "Time filter",
          allLabel: "All time",
          value: filters.range === "all" ? "All" : filters.range,
          onChange: (v) => setFilter("range")(v === "All" ? "all" : v),
          options: ranges,
        },
      ]}
    >
      <EventSelect
        categories={choices.categories}
        value={filters.event}
        onChange={setFilter("event")}
      />
    </ListToolbar>
  );
}
