"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
import PersonCell from "@/components/PersonCell";
import { Meter } from "@/components/DataStates";
import { pillClass } from "@/components/days/DayBits";
import { personSub, sentLabel } from "@/components/days/dayFormat";
import {
  canPick, reviewedLine, rowAction, statusMeta,
} from "./reviewModel";

const dash = (value, started) => (started && value !== null && value !== undefined ? value : "—");

function CheckCell({ item, selection }) {
  const pickable = canPick(item);
  return (
    <td className="col-check">
      <label className="wk-check" htmlFor={`tpr-pick-${item.user.id}`}>
        <input
          id={`tpr-pick-${item.user.id}`}
          type="checkbox"
          disabled={!pickable}
          checked={pickable && selection.ids.includes(item.id)}
          onChange={() => selection.toggle(item.id)}
        />
        <span className="wk-sr">{`Select ${item.user.name}`}</span>
      </label>
    </td>
  );
}

// minPct: the company's low coverage limit (the meter turns orange below it), if known.
function CoverageCell({ pct, minPct }) {
  if (pct === null || pct === undefined) return "—";
  const low = minPct !== null && minPct !== undefined && pct < minPct;
  return (
    <div className="wk-tpr-cov">
      <Meter pct={Math.min(100, pct)} tone={low ? "warning" : undefined} label={`${pct}%`} />
      <span>{`${pct}%`}</span>
    </div>
  );
}

function WarningsCell({ count }) {
  if (count === null || count === undefined) return "—";
  if (count === 0) {
    return (
      <span className="wk-day-noflag">
        <Icon name="check_circle" size={15} />
        None
      </span>
    );
  }
  return (
    <span className="wk-tpr-warn">
      <Icon name="warning" size={15} />
      {count}
      <span className="wk-sr">{count === 1 ? " warning" : " warnings"}</span>
    </span>
  );
}

function SentCell({ item }) {
  const sub = reviewedLine(item);
  return (
    <div className="wk-tpr-sent">
      <span>{sentLabel(item.submittedAt)}</span>
      {item.sentLate && <span className="wk-pill wk-pill--warn wk-pill--plain">late</span>}
      {sub && <small className="wk-muted">{sub}</small>}
    </div>
  );
}

function ActionCell({ item, onRemind }) {
  const action = rowAction(item);
  const who = <span className="wk-sr">{` ${item.user.name}`}</span>;
  if (action === "REMIND") {
    return (
      <button
        type="button"
        className="wk-btn wk-btn--ghost wk-btn--sm"
        onClick={() => onRemind(item.user)}
      >
        <Icon name="notifications" size={16} />
        Remind
        {who}
      </button>
    );
  }
  if (!action) return null;
  const review = action === "REVIEW";
  return (
    <Link
      href={`/dashboard/tour-programs/${item.id}`}
      className={`wk-btn ${review ? "wk-btn--secondary" : "wk-btn--ghost"} wk-btn--sm`}
    >
      {review ? "Review" : "View"}
      {who}
    </Link>
  );
}

function ReviewRow({
  item, selection, onRemind, minPct,
}) {
  const started = item.status !== "NOT_STARTED";
  const meta = statusMeta(item.status);
  const picked = canPick(item) && selection.ids.includes(item.id);
  return (
    <tr className={picked ? "is-selected" : undefined}>
      <CheckCell item={item} selection={selection} />
      <td><PersonCell name={item.user.name} sub={personSub(item.user)} /></td>
      <td><span className={pillClass(meta.tone)}>{meta.label}</span></td>
      <td>{`${item.plannedDays ?? 0}/${item.workingDays ?? "—"}`}</td>
      <td>{dash(item.fieldDays, started)}</td>
      <td>{dash(item.plannedVisits, started)}</td>
      <td><CoverageCell pct={started ? item.coveragePct : null} minPct={minPct} /></td>
      <td><WarningsCell count={started ? item.warningCount : null} /></td>
      <td><SentCell item={item} /></td>
      <td className="col-actions"><ActionCell item={item} onRemind={onRemind} /></td>
    </tr>
  );
}

function AllCheck({ items, selection }) {
  const pickable = items.filter(canPick).map((i) => i.id);
  const all = pickable.length > 0 && pickable.every((id) => selection.ids.includes(id));
  return (
    <th scope="col" className="col-check">
      <label className="wk-check" htmlFor="tpr-pick-all">
        <input
          id="tpr-pick-all"
          type="checkbox"
          disabled={pickable.length === 0}
          checked={all}
          onChange={() => selection.setAll(!all, pickable)}
        />
        <span className="wk-sr">Select every sent plan on this page</span>
      </label>
    </th>
  );
}

const HEADS = ["Person", "Status", "Days", "Field days", "Visits", "Coverage", "Warnings", "Sent"];

// One page of people with their plan for the month. Only sent plans can be ticked.
// onRemind(person); minPct: the low coverage limit, if known. visits: the column word.
export default function ReviewTable({
  items, selection, onRemind, minPct, visits = "Visits",
}) {
  return (
    <div className="wk-table-wrap">
      <table className="wk-table wk-day-table wk-tpr-table">
        <thead>
          <tr>
            <AllCheck items={items} selection={selection} />
            {HEADS.map((h) => <th key={h} scope="col">{h === "Visits" ? visits : h}</th>)}
            <th scope="col" className="col-actions"><span className="wk-sr">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <ReviewRow
              key={item.user.id}
              item={item}
              selection={selection}
              onRemind={onRemind}
              minPct={minPct}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
