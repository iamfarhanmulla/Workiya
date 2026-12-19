"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import Modal from "@/components/Modal";
import FormError from "@/components/FormError";
import { askClientChange, DUPLICATE_REASON } from "@/lib/clientChanges";
import { ReasonField, SendFooter } from "./AskAddDrawer";
import useClientSearch from "./useClientSearch";
import useSend from "./useSend";

const ID = "cc-remove";

function ReasonChips({ reasons, value, onChange }) {
  return (
    <div className="wk-cc-fs">
      <span className="wk-label" id={`${ID}-why`}>Why?</span>
      <div className="wk-cc-reasons" role="group" aria-labelledby={`${ID}-why`}>
        {reasons.map((r) => (
          <button
            key={r}
            type="button"
            className="wk-cc-chip"
            aria-pressed={value === r}
            onClick={() => onChange(r)}
          >
            {value === r && <Icon name="check" size={14} />}
            {r}
          </button>
        ))}
      </div>
    </div>
  );
}

// "Duplicate" asks which client it duplicates: a search over the person's listed clients.
function DuplicateOf({ account, value, onChange }) {
  const [text, setText] = useState("");
  const found = useClientSearch(text, { listStatus: "LISTED" });
  const items = found.items.filter((a) => a.id !== account.id).slice(0, 6);
  if (value) {
    return (
      <div className="wk-cc-note">
        <Icon name="content_copy" size={16} />
        <span>{`Same as ${value.name}`}</span>
        <button
          type="button"
          className="wk-btn wk-btn--ghost wk-btn--xs"
          onClick={() => onChange(null)}
        >
          Change
        </button>
      </div>
    );
  }
  return (
    <div className="wk-cc-fs">
      <label className="wk-label" htmlFor={`${ID}-dup`}>Which one is it the same as?</label>
      <input
        id={`${ID}-dup`}
        className="wk-input"
        placeholder="Search name or phone"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {items.length > 0 && (
        <ul className="wk-cc-results">
          {items.map((a) => (
            <li key={a.id}>
              <button type="button" className="wk-cc-result" onClick={() => onChange(a)}>
                <span>
                  {a.name}
                  <small>{[a.categoryName, a.areaName].filter(Boolean).join(" · ")}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function body(account, choice, duplicate, note) {
  return {
    type: "REMOVE",
    accountId: account.id,
    removalReason: choice,
    duplicateOfAccountId: choice === DUPLICATE_REASON ? duplicate?.id ?? null : null,
    reason: note.trim() || null,
  };
}

// "Ask to remove": a reason from the company's list and an optional note. Past visits stay.
export default function AskRemoveModal({
  account, rules, approver, singular, onClose, onSent,
}) {
  const [choice, setChoice] = useState("");
  const [duplicate, setDuplicate] = useState(null);
  const [note, setNote] = useState("");
  const send = useSend();
  const submit = async () => {
    if (!choice) return send.setError("Choose a reason.");
    if (choice === DUPLICATE_REASON && !duplicate) return send.setError("Choose which one.");
    const data = await send.run(() => askClientChange(body(account, choice, duplicate, note)));
    return data && onSent(data.request);
  };
  const where = [account.categoryName, account.areaName].filter(Boolean).join(" · ");
  return (
    <Modal
      icon="person_remove"
      tone="danger"
      title={`Ask to remove ${account.name}?`}
      sub={where || singular}
      labelId={`${ID}-title`}
      onClose={onClose}
      footer={<SendFooter onCancel={onClose} onSend={submit} busy={send.busy} danger />}
    >
      <ReasonChips reasons={rules.removalReasons} value={choice} onChange={setChoice} />
      {choice === DUPLICATE_REASON && (
        <DuplicateOf account={account} value={duplicate} onChange={setDuplicate} />
      )}
      <ReasonField id={`${ID}-note`} label="Note (optional)" value={note} onChange={setNote} />
      <div className="wk-cc-note">
        <Icon name="info" size={16} />
        <span>
          {`Past visits stay in reports. If ${approver} approves, the ${singular.toLowerCase()}`
            + " is taken off your future plan days."}
        </span>
      </div>
      <FormError message={send.error} />
    </Modal>
  );
}
