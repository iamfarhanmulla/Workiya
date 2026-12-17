"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { travelIcon } from "@/lib/workDays";
import { newKey } from "./dayRulesForm";

function AddMode({ modes, onAdd }) {
  const [name, setName] = useState(null);
  const add = () => {
    const clean = (name || "").trim();
    const taken = modes.some((m) => m.name.toLowerCase() === clean.toLowerCase());
    if (clean && !taken) onAdd(clean);
    setName(null);
  };
  if (name === null) {
    return (
      <button type="button" className="wk-dr-chip wk-dr-chip--add" onClick={() => setName("")}>
        <Icon name="add" size={15} />
        Add
      </button>
    );
  }
  return (
    <input
      className="wk-input wk-dr-chip-input"
      aria-label="New travel mode"
      maxLength={40}
      // eslint-disable-next-line jsx-a11y/no-autofocus -- typed right after pressing Add
      autoFocus
      value={name}
      onChange={(e) => setName(e.target.value)}
      onBlur={add}
      onKeyDown={(e) => {
        if (e.key === "Enter") add();
        if (e.key === "Escape") setName(null);
      }}
    />
  );
}

// Travel modes as removable chips, plus "Add".
export default function TravelModesChips({ modes, setModes }) {
  return (
    <div className="wk-card-bd wk-dr-chips">
      {modes.map((m) => (
        <span key={m.key} className="wk-dr-chip">
          <Icon name={travelIcon(m.name)} size={15} />
          {m.name}
          <button
            type="button"
            className="wk-dr-chip-x"
            aria-label={`Remove ${m.name}`}
            onClick={() => setModes(modes.filter((x) => x.key !== m.key))}
          >
            <Icon name="close" size={14} />
          </button>
        </span>
      ))}
      <AddMode modes={modes} onAdd={(name) => setModes([...modes, { key: newKey(), name }])} />
    </div>
  );
}
