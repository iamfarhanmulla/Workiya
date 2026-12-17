"use client";

// Labelled inputs for dialogs and forms. onChange receives the new value, not the event.

function Label({ id, label, required }) {
  return (
    <label htmlFor={id} className="wk-label">
      {label}
      {required && <span className="wk-req" aria-hidden="true">*</span>}
    </label>
  );
}

// The ids of the help and error lines under a field, for aria-describedby.
function describedBy(id, hint, error) {
  const ids = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

// error: what is wrong with this field (e.g. from the API); shown under it in red.
export function TextField({
  id, label, required = false, value, onChange, type = "text", placeholder, hint,
  autoComplete, error = "",
}) {
  return (
    <div className="wk-field">
      <Label id={id} label={label} required={required} />
      <input
        id={id}
        className={`wk-input${error ? " is-invalid" : ""}`}
        type={type}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
      {error && <span className="wk-error-text" id={`${id}-error`} role="alert">{error}</span>}
      {hint && <span className="wk-help" id={`${id}-hint`}>{hint}</span>}
    </div>
  );
}

// options: [{ value, label }]. placeholder adds an empty first option.
export function SelectField({
  id, label, required = false, value, onChange, options, placeholder, hint, disabled = false,
}) {
  return (
    <div className="wk-field">
      <Label id={id} label={label} required={required} />
      <select
        id={id}
        className="wk-select"
        required={required}
        value={value ?? ""}
        disabled={disabled}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(e) => onChange(e.target.value)}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {hint && <span className="wk-help" id={`${id}-hint`}>{hint}</span>}
    </div>
  );
}
