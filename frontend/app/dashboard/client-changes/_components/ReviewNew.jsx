"use client";

import { useState } from "react";
import Drawer from "@/components/clientChanges/Drawer";
import FormError from "@/components/FormError";
import Icon from "@/components/Icon";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import {
  CloseFooter, Decided, DecideFooter, Details, firstName, NoteField, ReasonBlock,
} from "./ReviewParts";
import { useQueueAreas } from "./QueueFilters";
import {
  compareRows, copyChoices, newClientBody, rejectBody,
} from "./reviewModel";

function Compare({ rows }) {
  return (
    <div className="wk-cc-cmp" role="group" aria-label="Asked for and already on the list">
      <div className="hd"><span className="wk-sr">Field</span></div>
      <div className="hd">Asked for</div>
      <div className="hd">Already on the list</div>
      {rows.map((r, i) => {
        const last = i === rows.length - 1 ? " is-last" : "";
        return [
          <div key={`${r.key}-k`} className={`k${last}`}>{r.label}</div>,
          <div key={`${r.key}-a`} className={`${r.tone}${last}`}>{r.asked}</div>,
          <div key={`${r.key}-b`} className={`${r.tone === "same" ? "same" : ""}${last}`}>
            {r.existing}
          </div>,
        ];
      })}
    </div>
  );
}

function Choice({
  value, onChange, candidate, client, singular, asker,
}) {
  const opt = (key, title, help) => (
    <label className={value === key ? "is-on" : undefined}>
      <input type="radio" name="cc-choice" checked={value === key} onChange={() => onChange(key)} />
      <span>
        <b>{title}</b>
        <small>{help}</small>
      </span>
    </label>
  );
  const word = singular.toLowerCase();
  return (
    <div className="wk-cc-fs">
      <span className="wk-label">What should happen?</span>
      <div className="wk-cc-choice">
        {opt("SAME", `Same ${word}: keep ${candidate.name}`, "The request is closed as a duplicate;"
          + " any visits move to the existing one. You can copy new details across below.")}
        {opt("NEW", `Different ${word}: add as new`, `${client.name} joins ${asker}'s list.`)}
      </div>
    </div>
  );
}

function CopyChoices({
  choices, value, onChange, candidate,
}) {
  if (!choices.length) return null;
  const flip = (field) => onChange(value.includes(field)
    ? value.filter((f) => f !== field) : [...value, field]);
  return (
    <div className="wk-cc-copy" role="group" aria-label={`Copy onto ${candidate.name}`}>
      <span className="wk-label">{`Copy onto ${candidate.name}`}</span>
      {choices.map((c) => (
        <label key={c.field} className="wk-check">
          <input type="checkbox" checked={value.includes(c.field)} onChange={() => flip(c.field)} />
          {`${c.label}: ${c.value}`}
        </label>
      ))}
    </div>
  );
}

// Category and area can be corrected before approving a new client.
function Edits({
  client, edits, setEdits, companyId, areaWord,
}) {
  const { clientTypes, features } = useCompanySetup(companyId);
  const areas = useQueueAreas(features.territory, companyId);
  const categories = clientTypes.find((t) => t.id === client.clientTypeId)?.categories || [];
  const select = (key, label, options, none) => (
    <div className="wk-field">
      <label className="wk-label" htmlFor={`cc-edit-${key}`}>{label}</label>
      <select
        id={`cc-edit-${key}`}
        className="wk-select"
        value={edits[key] ?? ""}
        onChange={(e) => setEdits({ ...edits, [key]: e.target.value })}
      >
        <option value="">{none}</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </div>
  );
  if (!categories.length && !features.territory) return null;
  return (
    <div className="wk-cc-form">
      {categories.length > 0 && select("categoryId", "Category", categories, "No category")}
      {features.territory && select("areaId", areaWord, areas, `No ${areaWord.toLowerCase()}`)}
    </div>
  );
}

function useNewReview(detail) {
  const candidates = detail.candidates?.length ? detail.candidates : detail.request.candidates;
  const [state, setState] = useState({
    pick: 0,
    choice: candidates?.length ? "SAME" : "NEW",
    copy: [],
    edits: { categoryId: detail.client.categoryId ?? "", areaId: detail.client.areaId ?? "" },
    note: "",
  });
  const set = (key) => (value) => setState((s) => ({ ...s, [key]: value }));
  return {
    ...state, set, candidates: candidates || [], candidate: candidates?.[state.pick] || null,
  };
}

function bodyFor(r, client) {
  return newClientBody({
    choice: r.choice,
    candidate: r.candidate,
    copy: r.copy,
    edits: r.edits,
    base: client,
    note: r.note,
  });
}

// The possible duplicate: which one (when several), the compare and same or different.
function DuplicateBlock({
  r, request, client, words,
}) {
  return (
    <>
      <div className="wk-cc-dup">
        <Icon name="content_copy" size={20} />
        <div className="wk-cc-dup-main">
          <b>Possible duplicate</b>
          <br />
          {`Looks like ${r.candidate.name}, who is already on the list.`}
        </div>
      </div>
      {r.candidates.length > 1 && (
        <select
          className="wk-select"
          aria-label="Compare with"
          value={r.pick}
          onChange={(e) => r.set("pick")(Number(e.target.value))}
        >
          {r.candidates.map((c, i) => <option key={c.id} value={i}>{c.name}</option>)}
        </select>
      )}
      <Compare rows={compareRows(request, client, r.candidate, words.area)} />
      <Choice
        value={r.choice}
        onChange={r.set("choice")}
        candidate={r.candidate}
        client={client}
        singular={words.singular}
        asker={firstName(request.requestedBy)}
      />
    </>
  );
}

function NewFooter({
  r, client, decide, onClose,
}) {
  const reject = () => {
    const body = rejectBody(r.note);
    if (!body) return decide.setError("Add a note saying why.");
    return decide.decide(body);
  };
  return (
    <DecideFooter busy={decide.busy} onReject={reject} onCancel={onClose}>
      <button
        type="button"
        className="wk-btn wk-btn--primary"
        disabled={decide.busy}
        onClick={() => decide.decide(bodyFor(r, client))}
      >
        <Icon name="check" />
        {r.candidate ? "Confirm" : "Approve"}
      </button>
    </DecideFooter>
  );
}

// A new client: side by side with a possible duplicate (same or different person), or the
// asked details with category and area to correct; Reject needs a note.
export default function ReviewNew({
  head, detail, words, decide, companyId,
}) {
  const { request, client } = detail;
  const r = useNewReview(detail);
  if (!detail.mayDecide) {
    return (
      <Drawer {...head} footer={<CloseFooter onClose={head.onClose} />}>
        <ReasonBlock request={request} />
        <Decided request={request} />
      </Drawer>
    );
  }
  const same = r.choice === "SAME" && r.candidate;
  const footer = <NewFooter r={r} client={client} decide={decide} onClose={head.onClose} />;
  return (
    <Drawer {...head} footer={footer}>
      <ReasonBlock request={request} />
      {r.candidate
        ? <DuplicateBlock r={r} request={request} client={client} words={words} />
        : <Details client={client} areaWord={words.area} />}
      {same ? (
        <CopyChoices
          choices={copyChoices(client, r.candidate)}
          value={r.copy}
          onChange={r.set("copy")}
          candidate={r.candidate}
        />
      ) : (
        <Edits
          client={client}
          edits={r.edits}
          setEdits={r.set("edits")}
          companyId={companyId}
          areaWord={words.area}
        />
      )}
      <NoteField request={request} value={r.note} onChange={r.set("note")} />
      <FormError message={decide.error} />
    </Drawer>
  );
}
