"use client";

import Icon from "@/components/Icon";
import RowButton from "@/components/RowButton";
import {
  AWAY_FIELDS, COUNTS_AS, blankDayType, isAwayType, withDayTypeChange,
} from "./dayRulesForm";

const AWAY_NOTE = "Leave and holiday days never need location or visits.";

const TOGGLES = [
  ["visitsExpected", "Visits expected"],
  ["locationNeeded", "Location needed"],
  ["shownToReps", "Shown to reps"],
];

function NameCell({ row, onChange }) {
  if (row.code) {
    return (
      <span className="wk-dr-type-name">
        <Icon name={row.icon} />
        {row.name}
      </span>
    );
  }
  return (
    <span className="wk-dr-type-name">
      <Icon name={row.icon} />
      <input
        className="wk-input"
        aria-label="Day type name"
        maxLength={60}
        placeholder="Name, e.g. Stockist day"
        value={row.name}
        onChange={(e) => onChange({ name: e.target.value })}
      />
    </span>
  );
}

function TypeRow({ row, onChange, onRemove }) {
  const name = row.name || "new day type";
  return (
    <tr>
      <td><NameCell row={row} onChange={onChange} /></td>
      <td>
        <select
          className="wk-select wk-dr-counts"
          aria-label={`${name} counts as`}
          value={row.countsAs}
          onChange={(e) => onChange({ countsAs: e.target.value })}
        >
          {COUNTS_AS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </td>
      {TOGGLES.map(([field, label]) => {
        const fixed = isAwayType(row) && AWAY_FIELDS.includes(field);
        return (
          <td key={field}>
            <label className="wk-switch" title={fixed ? AWAY_NOTE : undefined}>
              <input
                type="checkbox"
                aria-label={`${name}: ${label}`}
                checked={fixed ? false : Boolean(row[field])}
                disabled={fixed}
                onChange={(e) => onChange({ [field]: e.target.checked })}
              />
            </label>
          </td>
        );
      })}
      <td className="col-actions">
        {!row.code && (
          <RowButton icon="delete" label={`Remove ${name}`} danger onClick={onRemove} />
        )}
      </td>
    </tr>
  );
}

// Day types a rep can choose when starting the day. Built-ins can be hidden, not removed.
export default function DayTypesTable({ rows, setRows }) {
  const change = (key, patch) => setRows(rows.map((r) => (
    r.key === key ? withDayTypeChange(r, patch) : r)));
  return (
    <>
      <div className="wk-table-wrap">
        <table className="wk-table wk-day-table">
          <thead>
            <tr>
              <th scope="col">Day type</th>
              <th scope="col">Counts as</th>
              {TOGGLES.map(([field, label]) => <th key={field} scope="col">{label}</th>)}
              <th scope="col" className="col-actions"><span className="wk-sr">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <TypeRow
                key={row.key}
                row={row}
                onChange={(patch) => change(row.key, patch)}
                onRemove={() => setRows(rows.filter((r) => r.key !== row.key))}
              />
            ))}
          </tbody>
        </table>
      </div>
      <div className="wk-card-bd">
        <button
          type="button"
          className="wk-btn wk-btn--ghost wk-btn--sm"
          onClick={() => setRows([...rows, blankDayType()])}
        >
          <Icon name="add" />
          Add day type
        </button>
      </div>
    </>
  );
}
