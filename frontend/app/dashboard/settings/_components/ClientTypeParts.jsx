"use client";

import { EmptyState } from "@/components/DataStates";
import RowButton from "@/components/RowButton";

const KIND = {
  TEXT: "Text",
  NUMBER: "Number",
  DATE: "Date",
  DAY_MONTH: "Day and month",
  BOOLEAN: "Yes / no",
  SELECT: "List",
  MULTI_SELECT: "List (many)",
  PHONE: "Phone",
  EMAIL: "Email",
};

const kindOf = (f) => {
  const kind = KIND[f.dataType] || f.dataType;
  return f.options ? `${kind} · ${f.options.length} options` : kind;
};

export function TypeList({
  types, selectedId, onSelect, onAdd,
}) {
  return (
    <nav className="wk-card wk-type-list" aria-label="Client types">
      {types.map((t) => (
        <button
          key={t.id}
          type="button"
          className={t.id === selectedId ? "is-on" : ""}
          aria-current={t.id === selectedId ? "true" : undefined}
          onClick={() => onSelect(t.id)}
        >
          <span className="material-symbols-outlined" aria-hidden="true">{t.icon || "label"}</span>
          {t.singular}
          <span className="wk-type-count">{t.clientCount.toLocaleString("en-IN")}</span>
        </button>
      ))}
      <button type="button" className="wk-type-add" onClick={onAdd}>
        <span className="material-symbols-outlined" aria-hidden="true">add</span>
        Add client type
      </button>
    </nav>
  );
}

function Actions({ name, onEdit, onDelete }) {
  return (
    <div className="wk-row-actions">
      <RowButton icon="edit" label={`Edit ${name}`} onClick={onEdit} />
      <RowButton icon="delete" label={`Delete ${name}`} danger onClick={onDelete} />
    </div>
  );
}

function ActionsHead() {
  return <th className="col-actions"><span className="wk-sr">Actions</span></th>;
}

export function FieldRows({ fields, onEdit, onDelete }) {
  if (fields.length === 0) return <EmptyState icon="dynamic_form" title="No extra fields" />;
  return (
    <table className="wk-table">
      <thead>
        <tr><th>Field</th><th>Kind</th><th>Required</th><ActionsHead /></tr>
      </thead>
      <tbody>
        {fields.map((f) => (
          <tr key={f.id}>
            <td className="is-primary">
              {f.label}
              {!f.clientTypeIds?.length && <span className="wk-muted"> · every type</span>}
            </td>
            <td>{kindOf(f)}</td>
            <td>{f.isRequired ? "Yes" : "No"}</td>
            <td className="col-actions">
              <Actions name={f.label} onEdit={() => onEdit(f)} onDelete={() => onDelete(f)} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function CategoryRows({ categories, onEdit, onDelete }) {
  if (categories.length === 0) return <EmptyState icon="label" title="No categories" />;
  return (
    <table className="wk-table">
      <thead>
        <tr>
          <th>Category</th>
          <th className="num">Clients</th>
          <th className="num">Visits a month</th>
          <ActionsHead />
        </tr>
      </thead>
      <tbody>
        {categories.map((c) => (
          <tr key={c.id}>
            <td><span className={`wk-cat wk-cat--${c.color || "slate"}`}>{c.name}</span></td>
            <td className="num">{c.clientCount.toLocaleString("en-IN")}</td>
            <td className="num">{c.visitsPerMonth ?? "—"}</td>
            <td className="col-actions">
              <Actions name={c.name} onEdit={() => onEdit(c)} onDelete={() => onDelete(c)} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
