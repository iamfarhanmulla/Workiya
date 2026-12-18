"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { fmtDayList } from "@/lib/tourPrograms";
import { MAX_CLIENTS, needText, visibleRows } from "./planDayModel";

function othersLine(row) {
  if (!row.others.length) return row.selected ? "first visit this month" : "not planned yet";
  return `${row.selected ? "also" : "planned"} ${fmtDayList(row.others)}`;
}

function ClientRow({ row, onToggle, atMax }) {
  const { client } = row;
  const need = needText(row);
  const cls = `wk-tp-cl${row.selected ? " is-sel" : ""}${row.full ? " is-full" : ""}`;
  const id = `tp-cl-${client.id}`;
  return (
    <li>
      <label className={cls} htmlFor={id}>
        <span className="wk-check">
          <input
            id={id}
            type="checkbox"
            checked={row.selected}
            disabled={!row.selected && atMax}
            onChange={() => onToggle(client.id)}
          />
        </span>
        <span style={{ minWidth: 0 }}>
          <span className="wk-tp-cl-name">{client.name}</span>
          <span className="wk-tp-cl-meta">
            {[client.typeName, client.areaName].filter(Boolean).join(" · ")}
          </span>
        </span>
        <span className="wk-tp-cat">
          {client.categoryColor && <i style={{ background: client.categoryColor }} />}
          {client.category || "—"}
        </span>
        <span className="wk-tp-cl-need">
          <b>{need.head}</b>
          {" "}
          <span className={row.selected ? "up" : ""}>{need.tail}</span>
          <small>{othersLine(row)}</small>
        </span>
      </label>
    </li>
  );
}

function Chip({
  on, label, count, onClick,
}) {
  return (
    <button type="button" className="wk-filter-chip" aria-pressed={on} onClick={onClick}>
      {label}
      <span className="wk-filter-chip-count">{count}</span>
    </button>
  );
}

function Toolbar({
  search, onSearch, needsOnly, onNeeds, counts,
}) {
  return (
    <div className="wk-tp-clients-tb">
      <div className="wk-input-wrap">
        <Icon name="search" />
        <input
          className="wk-input"
          type="search"
          aria-label="Search clients"
          placeholder="Search client, category or area"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
      </div>
      <div className="wk-filter-chips">
        <Chip
          on={needsOnly}
          label="Needs visits"
          count={counts.needsCount}
          onClick={() => onNeeds(true)}
        />
        <Chip on={!needsOnly} label="All" count={counts.allCount} onClick={() => onNeeds(false)} />
      </div>
    </div>
  );
}

function LimitBar({ count, max }) {
  const over = max && count > max;
  const pct = max ? Math.min(100, Math.round((100 * count) / max)) : 0;
  return (
    <div className="wk-tp-sum" role="status">
      <Icon name="done_all" size={16} />
      <span>
        <b>{`${count} client${count === 1 ? "" : "s"}`}</b>
        {` selected · ${count} visit${count === 1 ? "" : "s"} on this day`}
      </span>
      {max ? (
        <>
          <div className={`wk-meter${over ? " wk-meter--orange" : ""}`} aria-hidden="true">
            <span style={{ width: `${pct}%` }} />
          </div>
          <span className={over ? "wk-tp-warn" : ""}>{`limit ${max}`}</span>
        </>
      ) : null}
    </div>
  );
}

// The clients to visit on the day: in the chosen areas, most needed first, with how many
// visits each has this month. rows: planDayModel clientRows; onToggle(id).
export default function ClientPicker({
  rows, areaIds, title, maxPerDay, onToggle,
}) {
  const [search, setSearch] = useState("");
  const [needsOnly, setNeedsOnly] = useState(true);
  const view = visibleRows(rows, { areaIds, needsOnly, search });
  const count = rows.filter((r) => r.selected).length;
  const atMax = count >= MAX_CLIENTS;
  return (
    <div className="wk-tp-fs">
      <div className="wk-tp-fs-h">
        <span className="wk-label">{title}</span>
        <span className="wk-help">Most needed first · visits planned / needed this month</span>
      </div>
      <div className="wk-tp-clients">
        <Toolbar
          search={search}
          onSearch={setSearch}
          needsOnly={needsOnly}
          onNeeds={setNeedsOnly}
          counts={view}
        />
        {view.rows.length === 0 ? (
          <p className="wk-tp-sec wk-muted">No clients match.</p>
        ) : (
          <ul className="wk-tp-cl-list" aria-label="Clients">
            {view.rows.map((r) => (
              <ClientRow key={r.client.id} row={r} onToggle={onToggle} atMax={atMax} />
            ))}
          </ul>
        )}
        <LimitBar count={count} max={maxPerDay} />
      </div>
    </div>
  );
}
