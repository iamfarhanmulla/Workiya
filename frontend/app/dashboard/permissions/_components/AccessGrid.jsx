"use client";

import {
  ACTIONS, ACTION_LABELS, SCOPE_LABELS, differsFromDefault,
} from "@/lib/permissions";

const OFF_TEXT = "Off for this company · switch it on in Modules to set access";

function NotUsed() {
  return <span className="wk-cell-na" title="Not used here" aria-label="Not used here" />;
}

function Head() {
  return (
    <thead>
      <tr>
        <th scope="col">Module</th>
        {ACTIONS.map((a) => <th scope="col" key={a} className="wk-center">{ACTION_LABELS[a]}</th>)}
        <th scope="col">Whose data</th>
      </tr>
    </thead>
  );
}

function ModuleName({ row, changed }) {
  return (
    <th scope="row" className="wk-access-module">
      <b>
        {changed && <span className="wk-changed-dot" aria-hidden="true" />}
        {row.name}
      </b>
      <span>{changed ? "Changed from default" : row.note}</span>
    </th>
  );
}

// A row that cannot be set: the module is off for the company, or the role can never have it.
function ClosedRow({ row, text }) {
  return (
    <tr className="is-off">
      <th scope="row" className="wk-access-module"><b>{row.name}</b><span>{row.note}</span></th>
      <td colSpan={ACTIONS.length + 1} className="wk-muted">{text}</td>
    </tr>
  );
}

function ScopeCell({
  row, value, onChange, disabled,
}) {
  if (!row.scopeChoices) return <td className="wk-muted">Company</td>;
  return (
    <td>
      <select
        className="wk-select wk-select--sm"
        aria-label={`${row.name}: whose data`}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        {row.scopeChoices.map((s) => <option key={s} value={s}>{SCOPE_LABELS[s]}</option>)}
      </select>
    </td>
  );
}

function EditRow({
  row, value, onChange, disabled,
}) {
  const toggle = (action, on) => onChange({
    granted: on ? [...value.granted, action] : value.granted.filter((a) => a !== action),
  });
  const changed = differsFromDefault({ ...row, granted: value.granted, scope: value.scope });
  return (
    <tr>
      <ModuleName row={row} changed={changed} />
      {ACTIONS.map((action) => (
        <td key={action} className="wk-center">
          {row.actions.includes(action) ? (
            <input
              type="checkbox"
              className="wk-check-input"
              aria-label={`${row.name}: ${ACTION_LABELS[action]}`}
              checked={value.granted.includes(action)}
              disabled={disabled}
              onChange={(e) => toggle(action, e.target.checked)}
            />
          ) : <NotUsed />}
        </td>
      ))}
      <ScopeCell
        row={row}
        value={value.scope}
        disabled={disabled}
        onChange={(scope) => onChange({ scope })}
      />
    </tr>
  );
}

// The grid of one role. roleLabel: "employees" / "managers", for rows the role cannot have.
export default function AccessGrid({
  grid, draft, onChange, disabled, roleLabel,
}) {
  return (
    <div className="wk-table-wrap">
      <table className="wk-table wk-access-grid">
        <Head />
        <tbody>
          {grid.modules.map((row) => {
            if (!row.moduleEnabled) {
              return <ClosedRow key={row.key} row={row} text={OFF_TEXT} />;
            }
            if (!row.available) {
              return <ClosedRow key={row.key} row={row} text={`Not available for ${roleLabel}`} />;
            }
            return (
              <EditRow
                key={row.key}
                row={row}
                value={draft[row.key]}
                disabled={disabled}
                onChange={(change) => onChange(row.key, change)}
              />
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// The Company Admin's grid: everything, on the whole company, never changeable.
export function AdminGrid({ modules }) {
  return (
    <div className="wk-table-wrap">
      <table className="wk-table wk-access-grid">
        <Head />
        <tbody>
          {modules.map((row) => (
            <tr key={row.key}>
              <ModuleName row={row} changed={false} />
              {ACTIONS.map((action) => (
                <td key={action} className="wk-center">
                  {row.actions.includes(action) ? (
                    <input
                      type="checkbox"
                      className="wk-check-input"
                      aria-label={`${row.name}: ${ACTION_LABELS[action]}`}
                      checked
                      disabled
                      readOnly
                    />
                  ) : <NotUsed />}
                </td>
              ))}
              <td className="wk-muted">Company</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
