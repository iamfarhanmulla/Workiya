"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { fmtDayList } from "@/lib/tourPrograms";
import { shortGroups } from "./tourModel";

const clientMeta = (a) => [a.category, a.areaName].filter(Boolean).join(" · ");

function PlanButton({ item, onPlan }) {
  if (!onPlan) return null;
  return (
    <button
      type="button"
      className="wk-btn wk-btn--secondary wk-btn--xs"
      aria-label={`Plan ${item.account.name}`}
      onClick={() => onPlan(item)}
    >
      Plan
    </button>
  );
}

function One({ item, onPlan }) {
  const {
    account, planned, needed, dates = [],
  } = item;
  const when = dates.length ? ` (${fmtDayList(dates)})` : "";
  const status = planned
    ? `${planned} of ${needed} planned${when}` : `Not planned · needs ${needed}`;
  return (
    <li className="wk-tp-issue">
      <span className="wk-tile wk-tile--sm wk-tile--or" aria-hidden="true">
        <Icon name={planned ? "person_alert" : "person_off"} />
      </span>
      <div className="wk-tp-issue-main">
        <b>{account.name}</b>
        {clientMeta(account) && ` · ${clientMeta(account)}`}
        <small>{status}</small>
      </div>
      <PlanButton item={item} onPlan={onPlan} />
    </li>
  );
}

function Group({ group, onPlan }) {
  const [open, setOpen] = useState(false);
  const first = group.items[0].account;
  const what = [first.category, first.typeName].filter(Boolean).join(" · ") || "Clients";
  const names = group.items.map((s) => s.account.name);
  const preview = names.length > 3 ? `${names.slice(0, 3).join(", ")} +${names.length - 3} more`
    : names.join(", ");
  return (
    <li className="wk-tp-issue">
      <span className="wk-tile wk-tile--sm wk-tile--or" aria-hidden="true">
        <Icon name="person_off" />
      </span>
      <div className="wk-tp-issue-main">
        <b>{`${group.items.length} not planned`}</b>
        {` · ${what}`}
        <small>{preview}</small>
        {open && (
          <ul className="wk-tp-issue-sub">
            {group.items.map((s) => (
              <li key={s.account.id}>
                <span>{s.account.name}</span>
                <PlanButton item={s} onPlan={onPlan} />
              </li>
            ))}
          </ul>
        )}
      </div>
      <button
        type="button"
        className="wk-btn wk-btn--secondary wk-btn--xs"
        aria-expanded={open}
        aria-label={`${open ? "Hide" : "Show"} ${what} not planned`}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? "Hide" : "Show"}
      </button>
    </li>
  );
}

// "Not planned or short": clients with fewer planned visits than they need. onPlan(item)
// opens a day to plan the client; null makes the list read only.
export default function ShortList({ short = [], onPlan = null }) {
  if (!short.length) return null;
  const rows = shortGroups(short);
  return (
    <div className="wk-tp-sec">
      <h3 className="wk-tp-sec-h">
        Not planned or short
        <span className="wk-count">{short.length}</span>
      </h3>
      <ul className="wk-tp-issues">
        {rows.map((r) => (r.kind === "one"
          ? <One key={r.key} item={r.item} onPlan={onPlan} />
          : <Group key={r.key} group={r} onPlan={onPlan} />))}
      </ul>
    </div>
  );
}
