"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { RuleRow, Toggle } from "./DayRuleRows";
import {
  APPROVER_HELP, APPROVERS, MANAGER_HELP, MANAGER_MODES, MAX_REASON_LENGTH,
} from "./clientChangesForm";

export function Seg({
  label, options, value, onChange,
}) {
  return (
    <div className="wk-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const switches = (clients) => [
  {
    key: "enabled",
    title: "Changes by employees need approval",
    desc: `Off: employees can't change the ${clients} list at all (only view it).`,
  },
  {
    key: "allowAdd",
    title: `Employees can ask to add ${clients}`,
    desc: "Includes adding someone new during a visit.",
  },
  {
    key: "allowEdit",
    title: `Employees can ask to change ${clients}`,
    desc: "Name, category, area, phone, address and your own fields.",
  },
  {
    key: "allowRemove",
    title: `Employees can ask to remove ${clients}`,
    desc: "Past visits always stay in reports.",
  },
];

// Who may ask for what, who approves and whether managers' own changes need approval.
// words: { clients } in a sentence.
export function AskRules({ form, set, words }) {
  return (
    <>
      {switches(words.clients).map(({ key, title, desc }) => (
        <RuleRow key={key} id={`cc-${key}`} title={title} desc={desc}>
          <Toggle label={title} value={form[key]} onChange={(v) => set(key, v)} />
        </RuleRow>
      ))}
      <RuleRow id="cc-approver" title="Who approves" desc={APPROVER_HELP[form.approver]}>
        <Seg
          label="Who approves"
          options={APPROVERS}
          value={form.approver}
          onChange={(v) => set("approver", v)}
        />
      </RuleRow>
      <RuleRow
        id="cc-managers"
        title="Changes made by managers"
        desc={MANAGER_HELP[String(form.managerChangesNeedApproval)]}
      >
        <Seg
          label="Changes made by managers"
          options={MANAGER_MODES}
          value={Boolean(form.managerChangesNeedApproval)}
          onChange={(v) => set("managerChangesNeedApproval", v)}
        />
      </RuleRow>
    </>
  );
}

function ReasonsEditor({ reasons, onChange, onDone }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    if (!draft.trim()) return;
    onChange([...reasons, draft.trim()]);
    setDraft("");
  };
  return (
    <div className="wk-cc-fs">
      {reasons.map((r, i) => (
        // The text is edited in place, so the position is the only stable key.
        // eslint-disable-next-line react/no-array-index-key
        <div className="wk-cc-reason-edit" key={i}>
          <input
            className="wk-input"
            aria-label={`Reason ${i + 1}`}
            maxLength={MAX_REASON_LENGTH}
            value={r}
            onChange={(e) => onChange(reasons.map((x, j) => (j === i ? e.target.value : x)))}
          />
          <button
            type="button"
            className="wk-btn wk-btn--ghost wk-btn--icon wk-btn--sm"
            aria-label={`Remove ${r || "reason"}`}
            onClick={() => onChange(reasons.filter((_, j) => j !== i))}
          >
            <Icon name="close" />
          </button>
        </div>
      ))}
      <div className="wk-cc-reason-edit">
        <input
          className="wk-input"
          aria-label="New reason"
          placeholder="Add a reason"
          maxLength={MAX_REASON_LENGTH}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <button type="button" className="wk-btn wk-btn--secondary wk-btn--sm" onClick={add}>
          <Icon name="add" />
          Add
        </button>
        <button type="button" className="wk-btn wk-btn--ghost wk-btn--sm" onClick={onDone}>
          Done
        </button>
      </div>
    </div>
  );
}

// The duplicate check and the reasons employees choose from when asking to remove.
export function CheckRules({ form, set }) {
  const [editing, setEditing] = useState(false);
  return (
    <>
      <RuleRow
        id="cc-dups"
        title="Warn about possible duplicates"
        desc="Same mobile number, or a very similar name in the same area."
      >
        <Toggle
          label="Warn about possible duplicates"
          value={form.duplicateCheck}
          onChange={(v) => set("duplicateCheck", v)}
        />
      </RuleRow>
      <RuleRow id="cc-reasons" title="Reasons for removing" desc="Shown to employees as choices.">
        {editing ? (
          <ReasonsEditor
            reasons={form.removalReasons}
            onChange={(v) => set("removalReasons", v)}
            onDone={() => setEditing(false)}
          />
        ) : (
          <div className="wk-cc-tags">
            {form.removalReasons.map((r) => <span key={r} className="wk-tag">{r}</span>)}
            <button
              type="button"
              className="wk-btn wk-btn--ghost wk-btn--xs"
              onClick={() => setEditing(true)}
            >
              <Icon name="edit" />
              Edit
            </button>
          </div>
        )}
      </RuleRow>
    </>
  );
}
