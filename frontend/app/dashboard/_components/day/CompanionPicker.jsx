"use client";

import Icon from "@/components/Icon";
import useLoad from "@/hooks/useLoad";
import { getCompanions } from "@/lib/workDays";
import { MAX_COMPANIONS } from "./dayCardModel";

const personLine = (p) => [p.name, p.designation].filter(Boolean).join(" · ");

function Chosen({ people, onRemove }) {
  if (people.length === 0) return null;
  return (
    <ul className="wk-rd-chips" aria-label="Chosen people">
      {people.map((p) => (
        <li key={p.id} className="wk-rd-chip is-on">
          {personLine(p)}
          <button
            type="button"
            className="wk-rd-chip-x"
            aria-label={`Remove ${p.name}`}
            onClick={() => onRemove(p.id)}
          >
            <Icon name="close" size={14} />
          </button>
        </li>
      ))}
    </ul>
  );
}

// Pick colleagues from GET /days/companions: "Working with" on the day card and "Who came
// with you?" on a visit report. value: chosen user ids; empty means alone.
export default function CompanionPicker({
  id, label, value, onChange, help, max = MAX_COMPANIONS,
}) {
  const list = useLoad(getCompanions, "companions", "Could not load your colleagues.");
  const people = list.data || [];
  const chosen = value.map((v) => people.find((p) => p.id === v)).filter(Boolean);
  const left = people.filter((p) => !value.includes(p.id));
  const full = value.length >= max;
  const add = (e) => {
    const next = Number(e.target.value);
    if (next) onChange([...value, next]);
  };
  return (
    <div className="wk-field">
      <label htmlFor={id} className="wk-label">{label}</label>
      <select
        id={id}
        className="wk-select"
        value=""
        onChange={add}
        disabled={list.loading || full || left.length === 0}
      >
        <option value="">
          {full ? `Up to ${max} people` : `${value.length ? "Add someone else" : "Alone"}`}
        </option>
        {left.map((p) => <option key={p.id} value={p.id}>{personLine(p)}</option>)}
      </select>
      <Chosen people={chosen} onRemove={(gone) => onChange(value.filter((v) => v !== gone))} />
      {list.error && <p className="wk-error-text" role="alert">{list.error}</p>}
      {help && <p className="wk-help">{help}</p>}
    </div>
  );
}
