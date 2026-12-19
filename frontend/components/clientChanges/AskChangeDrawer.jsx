"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import FormError from "@/components/FormError";
import { askClientChange, capitalize } from "@/lib/clientChanges";
import Drawer from "./Drawer";
import ClientRequestFields from "./ClientRequestFields";
import { ReasonField, SendFooter } from "./AskAddDrawer";
import useAskOptions from "./useAskOptions";
import useSend from "./useSend";
import {
  askProblem, changedKeys, fromAccount, toFields, visitsFor,
} from "./askForm";

const ID = "cc-edit";

// "Gold needs 3 visits a month instead of 2." when the category change needs more or fewer.
function visitsNote(opts, base, form) {
  if (base.categoryId === form.categoryId) return "";
  const from = visitsFor(opts.categories, base.categoryId);
  const to = visitsFor(opts.categories, form.categoryId);
  if (from === null || to === null || from === to) return "";
  const name = opts.categories.find((c) => String(c.id) === String(form.categoryId))?.name;
  return `${name} needs ${to} visits a month instead of ${from}. If approved, your plan`
    + ` shows ${Math.abs(to - from)} ${to > from ? "short" : "extra"} for them.`;
}

// The form against the client as it is now, the reason and sending.
function useAskChange(account, initial, onSent) {
  const [base] = useState(() => fromAccount(account));
  const [form, setForm] = useState(() => initial || base);
  const [reason, setReason] = useState("");
  const opts = useAskOptions(form.clientTypeId);
  const send = useSend();
  const keys = changedKeys(base, form);
  const submit = async () => {
    if (keys.length === 0) return send.setError("Change at least one detail.");
    const problem = askProblem(form, { reasonRequired: true, reason });
    if (problem) return send.setError(problem);
    const data = await send.run(() => askClientChange({
      type: "EDIT",
      accountId: account.id,
      fields: toFields(form, opts.allFields, keys),
      reason: reason.trim(),
    }));
    return data && onSent(data.request);
  };
  return {
    base,
    form,
    setField: (key, value) => setForm((f) => ({ ...f, [key]: value })),
    reason,
    setReason,
    opts,
    send,
    submit,
    note: visitsNote(opts, base, form),
  };
}

// "Ask to change": the client's details as they are now, editable; changed fields are
// highlighted with the current value under them. A reason is required. account: the client;
// initial: a form to start from (the client form after a 409). onAskRemove: switch to
// asking to remove (only when allowed).
export default function AskChangeDrawer({
  account, initial, approver, onClose, onSent, onAskRemove,
}) {
  const {
    base, form, setField, reason, setReason, opts, send, submit, note,
  } = useAskChange(account, initial, onSent);
  return (
    <Drawer
      title={`Ask to change ${account.name}`}
      sub={`Changed fields are highlighted. The current details stay until ${approver}`
        + " approves."}
      labelId={`${ID}-title`}
      onClose={onClose}
      footer={<SendFooter onCancel={onClose} onSend={submit} busy={send.busy} />}
    >
      <ClientRequestFields
        form={form}
        base={base}
        setField={setField}
        opts={opts}
        idPrefix={ID}
      />
      <ReasonField
        id={`${ID}-reason`}
        label="Reason"
        value={reason}
        onChange={setReason}
        help={`Required. ${capitalize(approver)} sees it when deciding.`}
      />
      {note && (
        <div className="wk-cc-note">
          <Icon name="calendar_month" size={16} />
          <span>{note}</span>
        </div>
      )}
      {onAskRemove && (
        <button
          type="button"
          className="wk-btn wk-btn--ghost wk-btn--ghost-danger"
          style={{ alignSelf: "flex-start" }}
          onClick={onAskRemove}
        >
          <Icon name="person_remove" />
          {`Ask to remove this ${opts.singular.toLowerCase()} instead`}
        </button>
      )}
      <FormError message={send.error} />
    </Drawer>
  );
}
