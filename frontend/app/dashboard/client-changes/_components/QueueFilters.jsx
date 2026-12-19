"use client";

import { useEffect, useState } from "react";
import ListToolbar from "@/components/ListToolbar";
import { listAreas } from "@/lib/companySetup";
import { TABS, tabCount } from "./queueModel";

// Waiting / New / Changes / Removals / Done, with the API's counts.
export function QueueChips({ list }) {
  return (
    <div className="wk-filter-chips" role="group" aria-label="Requests">
      {TABS.map((c) => {
        const count = tabCount(c.key, list.data, list.tab);
        return (
          <button
            key={c.key}
            type="button"
            className="wk-filter-chip"
            aria-pressed={list.tab === c.key}
            onClick={() => list.setTab(c.key)}
          >
            {c.label}
            {count !== null && <span className="wk-filter-chip-count">{count}</span>}
          </button>
        );
      })}
    </div>
  );
}

// Areas for the area filter, when the company uses territory.
export function useQueueAreas(enabled, companyId) {
  const [areas, setAreas] = useState([]);
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    listAreas(null, companyId).then((list) => active && setAreas(list || [])).catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled, companyId]);
  return areas;
}

function Choice({
  label, all, value, options, onChange,
}) {
  if (!options.length) return null;
  return (
    <select
      className="wk-select wk-toolbar-select"
      aria-label={label}
      value={value || ""}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : "")}
    >
      <option value="">{all}</option>
      {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
    </select>
  );
}

const KINDS = [{ id: "FIRST", name: "First tags" }, { id: "MOVE", name: "Moves" }];

// First tags / moves (the Locations tab).
function KindChoice({ value, onChange }) {
  return (
    <select
      className="wk-select wk-toolbar-select"
      aria-label="Kind of location request"
      value={value || ""}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">First tags and moves</option>
      {KINDS.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
    </select>
  );
}

function DuplicatesSwitch({ value, onChange }) {
  return (
    <label className="wk-switch" htmlFor="cc-dups">
      <input
        id="cc-dups"
        type="checkbox"
        checked={value}
        onChange={(e) => onChange(e.target.checked)}
      />
      Only possible duplicates
    </label>
  );
}

// Search, person, client type, area and "Only possible duplicates" (on the Locations tab:
// first tags or moves instead). types: the company's client types; areas: from
// useQueueAreas; words: { clientTypes, areas }.
export function QueueToolbar({
  list, types, areas, words,
}) {
  const { filters, setFilter } = list;
  const locations = list.tab === "LOCATION";
  return (
    <ListToolbar
      search={filters.search}
      onSearch={(v) => setFilter("search", v)}
      searchLabel="Search client or person"
      placeholder="Search client or person"
    >
      <Choice
        label="Person"
        all="All people"
        value={filters.userId}
        options={list.people}
        onChange={(v) => setFilter("userId", v)}
      />
      <Choice
        label="Client type"
        all={`All ${words.clientTypes}`}
        value={filters.clientTypeId}
        options={types.map((t) => ({ id: t.id, name: t.plural }))}
        onChange={(v) => setFilter("clientTypeId", v)}
      />
      <Choice
        label={words.area}
        all={`All ${words.areas}`}
        value={filters.areaId}
        options={areas}
        onChange={(v) => setFilter("areaId", v)}
      />
      {locations && <KindChoice value={filters.kind} onChange={(v) => setFilter("kind", v)} />}
      <span className="wk-spacer" />
      {!locations && (
        <DuplicatesSwitch
          value={filters.duplicatesOnly}
          onChange={(v) => setFilter("duplicatesOnly", v)}
        />
      )}
    </ListToolbar>
  );
}
