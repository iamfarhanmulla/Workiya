"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import FormError from "@/components/FormError";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { askClientChange } from "@/lib/clientChanges";
import ClientRequestFields, { TypeChoice } from "./ClientRequestFields";
import useAskOptions from "./useAskOptions";
import useDuplicateCheck from "./useDuplicateCheck";
import useSend from "./useSend";
import {
  askProblem, blankAsk, dupInput, toFields, withType,
} from "./askForm";

const ID = "cc-quick";

function DupNote({ dup, singular, areaName }) {
  if (!dup.checked) return null;
  if (!dup.candidates.length) {
    return (
      <div className="wk-cc-note">
        <Icon name="check_circle" size={16} />
        <span>
          {`No similar ${singular.toLowerCase()} found${areaName ? ` in ${areaName}` : ""}.`}
        </span>
      </div>
    );
  }
  return (
    <div className="wk-cc-dup" role="status">
      <Icon name="warning" size={20} />
      <div className="wk-cc-dup-main">
        <b>Similar ones already on the list</b>
        <ul>
          {dup.candidates.map((c) => (
            <li key={c.id}>{[c.name, c.area].filter(Boolean).join(" · ")}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// The short form for someone new met during the day: type, name, category, area and mobile.
// Saving sends a NEW request from a visit and starts the visit at once.
// name: what was searched; rules: the company's rules; onStarted(activityId); onCancel().
export default function QuickClientForm({
  name, rules, approver, onStarted, onCancel,
}) {
  const { clientTypes } = useCompanySetup();
  const [picked, setPicked] = useState(() => blankAsk({ name }));
  // Until a type is picked, the first one.
  const form = withType(picked, clientTypes);
  const opts = useAskOptions(form.clientTypeId);
  const dup = useDuplicateCheck(dupInput(form), rules.duplicateCheck);
  const send = useSend("Could not add the visit.");
  const setField = (key, value) => setPicked((f) => ({
    ...f, [key]: value, ...(key === "clientTypeId" ? { categoryId: "" } : {}),
  }));
  const areaName = opts.areas.find((a) => String(a.id) === form.areaId)?.name;
  const save = async () => {
    const problem = askProblem(form, { areaRequired: opts.territory });
    if (problem) return send.setError(problem);
    const data = await send.run(() => askClientChange({
      type: "NEW", fields: toFields(form, opts.allFields), source: "VISIT", visitNow: true,
    }));
    return data && onStarted(data.activityId);
  };
  return (
    <>
      <p className="wk-help">{`Goes to ${approver} for approval. The visit is saved now.`}</p>
      <TypeChoice
        types={opts.types}
        value={form.clientTypeId}
        onChange={(v) => setField("clientTypeId", v)}
      />
      <ClientRequestFields form={form} setField={setField} opts={opts} idPrefix={ID} short />
      <DupNote dup={dup} singular={opts.singular} areaName={areaName} />
      <FormError message={send.error} />
      <div className="wk-cc-dup-btns">
        <button type="button" className="wk-btn wk-btn--secondary" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="wk-btn wk-btn--primary"
          style={{ flex: 1 }}
          disabled={send.busy}
          onClick={save}
        >
          <Icon name="check" />
          {send.busy ? "Saving…" : "Save and start visit"}
        </button>
      </div>
    </>
  );
}
