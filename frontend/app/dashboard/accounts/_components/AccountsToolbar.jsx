"use client";

import Icon from "@/components/Icon";

function ViewButton({
  mode, icon, text, label, view, onView,
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={view === mode}
      onClick={() => onView(mode)}
    >
      <Icon name={icon} />
      {text}
    </button>
  );
}

// Search, status and the grid / list switch, in the list card's header row.
export default function AccountsToolbar({
  plural, list, view, onView,
}) {
  const lower = plural.toLowerCase();
  const toggle = { view, onView };
  return (
    <div className="wk-toolbar wk-toolbar--bare wk-field-tools">
      <div className="wk-input-wrap wk-toolbar-search">
        <Icon name="search" />
        <input
          type="text"
          className="wk-input"
          aria-label={`Search ${lower}`}
          placeholder="Name, city, phone or email…"
          value={list.search}
          onChange={(e) => list.setSearch(e.target.value)}
        />
      </div>
      <select
        className="wk-select wk-toolbar-select"
        aria-label="Status filter"
        value={list.status}
        onChange={(e) => list.setStatus(e.target.value)}
      >
        <option value="all">All statuses</option>
        <option value="active">Active</option>
        <option value="inactive">Inactive</option>
      </select>
      <div className="wk-seg" role="group" aria-label="Layout">
        <ViewButton mode="grid" icon="grid_view" text="Grid" label="Grid view" {...toggle} />
        <ViewButton mode="list" icon="table_rows" text="List" label="List view" {...toggle} />
      </div>
    </div>
  );
}
