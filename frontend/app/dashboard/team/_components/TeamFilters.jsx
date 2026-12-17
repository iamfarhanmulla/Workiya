"use client";

import Icon from "@/components/Icon";

export const NO_FILTERS = { search: "", branchId: "", designationId: "" };

// The HQs people are in, for the filter.
export function branchesOf(people) {
  const map = new Map();
  people.forEach((p) => p.branchId && map.set(p.branchId, p.branchName));
  return [...map].map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// Search, HQ and designation filters. children: extra controls on the right (view switch).
export default function TeamFilters({
  filters, setFilters, branches, designations, t, children,
}) {
  const set = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }));
  return (
    <div className="wk-toolbar wk-toolbar--bare">
      <div className="wk-input-wrap wk-toolbar-search">
        <Icon name="search" />
        <input
          className="wk-input"
          placeholder="Find a person"
          aria-label="Find a person"
          value={filters.search}
          onChange={set("search")}
        />
      </div>
      <select
        className="wk-select wk-toolbar-select"
        aria-label={t("branch.singular")}
        value={filters.branchId}
        onChange={set("branchId")}
      >
        <option value="">{`All ${t("branch.plural")}`}</option>
        {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
      <select
        className="wk-select wk-toolbar-select"
        aria-label="Designation"
        value={filters.designationId}
        onChange={set("designationId")}
      >
        <option value="">All designations</option>
        {designations.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
      </select>
      <span className="wk-spacer" />
      {children}
    </div>
  );
}
