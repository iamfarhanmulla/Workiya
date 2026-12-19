"use client";

import CustomFieldInputs from "@/components/CustomFieldInputs";

// The client's details in the ask drawers, two to a row. base: the client as it is now (Ask to
// change): changed fields are highlighted with the current value under them. opts: from
// useAskOptions. idPrefix keeps the ids unique per drawer.

function Was({ show, text }) {
  if (!show) return null;
  return (
    <div className="wk-cc-was">
      {"Now: "}
      <b>{text || "empty"}</b>
    </div>
  );
}

function TextInput({
  name, label, form, base, setField, idPrefix, full, type = "text",
}) {
  const id = `${idPrefix}-${name}`;
  const changed = Boolean(base) && (base[name] || "").trim() !== (form[name] || "").trim();
  return (
    <div className={`wk-field${full ? " is-full" : ""}`}>
      <label className="wk-label" htmlFor={id}>{label}</label>
      <input
        id={id}
        className={`wk-input${changed ? " wk-cc-chg" : ""}`}
        type={type}
        value={form[name]}
        onChange={(e) => setField(name, e.target.value)}
      />
      <Was show={changed} text={base?.[name]} />
    </div>
  );
}

function SelectInput({
  name, label, form, base, setField, idPrefix, options, none, nowText,
}) {
  const id = `${idPrefix}-${name}`;
  const changed = Boolean(base) && String(base[name] || "") !== String(form[name] || "");
  return (
    <div className="wk-field">
      <label className="wk-label" htmlFor={id}>{label}</label>
      <select
        id={id}
        className={`wk-select${changed ? " wk-cc-chg" : ""}`}
        value={form[name]}
        onChange={(e) => setField(name, e.target.value)}
      >
        <option value="">{none}</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
      <Was show={changed} text={nowText} />
    </div>
  );
}

// The type as a segmented control (new clients only).
export function TypeChoice({ types, value, onChange }) {
  if (types.length < 2) return null;
  return (
    <div className="wk-field">
      <span className="wk-label">Type</span>
      <div className="wk-segmented" role="group" aria-label="Client type">
        {types.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={String(value) === String(t.id)}
            onClick={() => onChange(String(t.id))}
          >
            {t.singular}
          </button>
        ))}
      </div>
    </div>
  );
}

const nameOf = (list, id) => list.find((x) => String(x.id) === String(id))?.name || "";

export default function ClientRequestFields({
  form, base = null, setField, opts, idPrefix, short = false,
}) {
  const common = {
    form, base, setField, idPrefix,
  };
  const areaOptions = opts.areas.map((a) => ({
    id: a.id, name: a.branchName ? `${a.name} (${a.branchName})` : a.name,
  }));
  return (
    <>
      <div className="wk-cc-form">
        <TextInput name="name" label="Name" full {...common} />
        {opts.categories.length > 0 && (
          <SelectInput
            name="categoryId"
            label="Category"
            options={opts.categories}
            none="No category"
            nowText={nameOf(opts.categories, base?.categoryId)}
            {...common}
          />
        )}
        {opts.territory && (
          <SelectInput
            name="areaId"
            label={opts.areaWord}
            options={areaOptions}
            none={`Choose ${opts.areaWord.toLowerCase()}`}
            nowText={nameOf(areaOptions, base?.areaId)}
            {...common}
          />
        )}
        <TextInput name="phoneNumber" label="Mobile" type="tel" {...common} />
        {!short && <TextInput name="email" label="Email" type="email" {...common} />}
        {!short && <TextInput name="address" label="Address" full {...common} />}
        {!short && <TextInput name="city" label="City" {...common} />}
      </div>
      {!short && opts.customFields.length > 0 && (
        <CustomFieldInputs
          fields={opts.customFields}
          values={form.extraFields}
          onChange={(next) => setField("extraFields", next)}
          idPrefix={`${idPrefix}-extra`}
        />
      )}
    </>
  );
}
