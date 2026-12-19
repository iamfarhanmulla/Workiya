"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import FormError from "@/components/FormError";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { askClientChange, capitalize } from "@/lib/clientChanges";
import Drawer from "./Drawer";
import ClientRequestFields, { TypeChoice } from "./ClientRequestFields";
import DuplicateWarning from "./DuplicateWarning";
import useAskOptions from "./useAskOptions";
import useDuplicateCheck from "./useDuplicateCheck";
import useSend from "./useSend";
import {
  askProblem, blankAsk, dupInput, toFields, withType,
} from "./askForm";

const ID = "cc-add";

export function SendFooter({
  onCancel, onSend, busy, danger = false, label = "Send for approval",
}) {
  return (
    <>
      <span className="wk-tp-sp" />
      <button type="button" className="wk-btn wk-btn--secondary" onClick={onCancel}>Cancel</button>
      <button
        type="button"
        className={`wk-btn ${danger ? "wk-btn--danger" : "wk-btn--primary"}`}
        disabled={busy}
        aria-busy={busy}
        onClick={onSend}
      >
        <Icon name="send" />
        {busy ? "Sending…" : label}
      </button>
    </>
  );
}

export function ReasonField({
  id, label, value, onChange, help, placeholder,
}) {
  return (
    <div className="wk-field">
      <label className="wk-label" htmlFor={id}>{label}</label>
      <textarea
        id={id}
        className="wk-textarea"
        rows={2}
        maxLength={500}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {help && <div className="wk-help">{help}</div>}
    </div>
  );
}

// The form (until a type is picked: the page's type or the first one), the duplicate check
// and sending. onSent(request) after the server took it.
function useAskAdd({
  initial, defaultTypeId, rules, onSent,
}) {
  const { clientTypes } = useCompanySetup();
  const [picked, setForm] = useState(initial || blankAsk({ clientTypeId: defaultTypeId || "" }));
  const [reason, setReason] = useState("");
  const form = withType(picked, clientTypes);
  const opts = useAskOptions(form.clientTypeId);
  const dup = useDuplicateCheck(dupInput(form), rules.duplicateCheck);
  const send = useSend();
  const setField = (key, value) => setForm((f) => ({
    ...f, [key]: value, ...(key === "clientTypeId" ? { categoryId: "" } : {}),
  }));
  const submit = async () => {
    const problem = askProblem(form, { areaRequired: opts.territory });
    if (problem) return send.setError(problem);
    const data = await send.run(() => askClientChange({
      type: "NEW",
      fields: toFields(form, opts.allFields),
      reason: reason.trim() || null,
      source: "CLIENTS",
    }));
    return data && onSent(data.request);
  };
  return {
    form, setField, reason, setReason, opts, dup, send, submit,
  };
}

// "Ask to add a client": the new client's details with a live duplicate check, sent to the
// person's approver. initial: a form to start from (e.g. the client form after a 409).
// onSent(request); onOpenExisting(candidate): the person picks the existing client instead.
export default function AskAddDrawer({
  initial, defaultTypeId, rules, approver, onClose, onSent, onOpenExisting,
}) {
  const a = useAskAdd({
    initial, defaultTypeId, rules, onSent,
  });
  return (
    <Drawer
      title={`Ask to add a ${a.opts.singular.toLowerCase()}`}
      sub={`${capitalize(approver)} approves it. You can visit them before that.`}
      labelId={`${ID}-title`}
      onClose={onClose}
      footer={<SendFooter onCancel={onClose} onSend={a.submit} busy={a.send.busy} />}
    >
      <TypeChoice
        types={a.opts.types}
        value={a.form.clientTypeId}
        onChange={(v) => a.setField("clientTypeId", v)}
      />
      <ClientRequestFields form={a.form} setField={a.setField} opts={a.opts} idPrefix={ID} />
      {!a.dup.dismissed && (
        <DuplicateWarning
          candidates={a.dup.candidates}
          singular={a.opts.singular}
          onOpen={onOpenExisting}
          onDismiss={a.dup.dismiss}
        />
      )}
      <ReasonField
        id={`${ID}-reason`}
        label="Why add them? (optional)"
        value={a.reason}
        onChange={a.setReason}
        placeholder="e.g. Opened recently in this area"
      />
      <div className="wk-cc-note">
        <Icon name="location_on" size={16} />
        <span>The location is not asked here. It is tagged at the first visit.</span>
      </div>
      <FormError message={a.send.error} />
    </Drawer>
  );
}
