"use client";

import Icon from "@/components/Icon";
import {
  ACTIONS, ACTION_LABELS, SCOPE_LABELS, differsFromDefault,
} from "@/lib/permissions";
import { modulesLabel } from "../../plans/_components/usePlans";

const OFF_TEXT = "Off for this company · switch it on in Modules to set access";

// The grid's group rows (prototype .gr): what can be set, then what cannot and why.
export function accessGroups(modules, roleLabel) {
  return [
    {
      key: "open",
      label: "Can be set",
      rows: modules.filter((m) => m.moduleEnabled && m.available),
    },
    { key: "off", label: "Off for this company", rows: modules.filter((m) => !m.moduleEnabled) },
    {
      key: "closed",
      label: `Not for ${roleLabel}`,
      rows: modules.filter((m) => m.moduleEnabled && !m.available),
    },
  ].filter((g) => g.rows.length > 0);
}

function NotUsed() {
  return <span className="wk-cell-na" title="Not used here" aria-label="Not used here" />;
}

// A real checkbox drawn as the prototype's tick tile (.ck); locked: always on, never changed.
function CheckTile({
  label, checked, disabled, locked, onChange,
}) {
  return (
    <span className={`wk-ctl-cki${locked ? " is-locked" : ""}`}>
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        readOnly={!onChange}
        onChange={onChange}
      />
      <span className="wk-ctl-ck" aria-hidden="true"><Icon name="check" size={13} /></span>
    </span>
  );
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

function GroupRow({ group }) {
  return (
    <tr className="wk-ctl-mx-group">
      <td colSpan={ACTIONS.length + 2}>
        <Icon name="folder" size={15} />
        {group.label}
        <span className="wk-ctl-mx-group-n">{` · ${modulesLabel(group.rows.length)}`}</span>
      </td>
    </tr>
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
            <CheckTile
              label={`${row.name}: ${ACTION_LABELS[action]}`}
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

function GridTable({ children }) {
  return (
    <div className="wk-table-wrap">
      <table className="wk-table wk-access-grid wk-ctl-mx wk-ctl-mx--sticky">
        <Head />
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

// The grid of one role. roleLabel: "employees" / "managers", for rows the role cannot have.
export default function AccessGrid({
  grid, draft, onChange, disabled, roleLabel,
}) {
  const row = (r) => {
    if (!r.moduleEnabled) return <ClosedRow key={r.key} row={r} text={OFF_TEXT} />;
    if (!r.available) {
      return <ClosedRow key={r.key} row={r} text={`Not available for ${roleLabel}`} />;
    }
    return (
      <EditRow
        key={r.key}
        row={r}
        value={draft[r.key]}
        disabled={disabled}
        onChange={(change) => onChange(r.key, change)}
      />
    );
  };
  return (
    <GridTable>
      {accessGroups(grid.modules, roleLabel).map((g) => [
        <GroupRow key={g.key} group={g} />,
        ...g.rows.map(row),
      ])}
    </GridTable>
  );
}

// The Company Admin's grid: everything, on the whole company, never changeable.
export function AdminGrid({ modules }) {
  return (
    <GridTable>
      {modules.map((r) => (
        <tr key={r.key}>
          <ModuleName row={r} changed={false} />
          {ACTIONS.map((action) => (
            <td key={action} className="wk-center">
              {r.actions.includes(action) ? (
                <CheckTile label={`${r.name}: ${ACTION_LABELS[action]}`} checked disabled locked />
              ) : <NotUsed />}
            </td>
          ))}
          <td className="wk-muted">Company</td>
        </tr>
      ))}
    </GridTable>
  );
}
