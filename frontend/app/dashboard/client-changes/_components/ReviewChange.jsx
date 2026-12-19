"use client";

import { useState } from "react";
import Drawer from "@/components/clientChanges/Drawer";
import FormError from "@/components/FormError";
import Icon from "@/components/Icon";
import { changeRows } from "@/lib/clientChanges";
import {
  CloseFooter, Decided, DecideFooter, Details, EffectNote, HistoryList, NoteField, ReasonBlock,
} from "./ReviewParts";
import { approveBody, rejectBody } from "./reviewModel";

// Now vs Asked for, one row per changed field; each can be ticked to approve only some.
// picked: the ticked fields (null: no ticks, read-only).
function ChangeTable({ rows, picked, onFlip }) {
  const pick = Boolean(picked);
  return (
    <div className={`wk-cc-cmp${pick ? " wk-cc-cmp--pick" : ""}`} role="group" aria-label="Changes">
      {pick && <div className="hd"><span className="wk-sr">Approve</span></div>}
      <div className="hd">Field</div>
      <div className="hd">Now</div>
      <div className="hd">Asked for</div>
      {rows.map((r, i) => {
        const last = i === rows.length - 1 ? " is-last" : "";
        return [
          pick && (
            <div key={`${r.field}-c`} className={last}>
              <input
                type="checkbox"
                aria-label={`Approve ${r.label}`}
                checked={picked.includes(r.field)}
                onChange={() => onFlip(r.field)}
              />
            </div>
          ),
          <div key={`${r.field}-k`} className={`k${last}`}>{r.label}</div>,
          <div key={`${r.field}-a`} className={last}>{r.from}</div>,
          <div key={`${r.field}-b`} className={`new${last}`}>{r.to}</div>,
        ];
      })}
    </div>
  );
}

function ApproveButtons({
  type, rows, picked, busy, onApprove,
}) {
  const some = type === "EDIT" && picked.length > 0 && picked.length < rows.length;
  return (
    <>
      {some && (
        <button
          type="button"
          className="wk-btn wk-btn--secondary"
          disabled={busy}
          onClick={() => onApprove(picked)}
        >
          {`Approve only ${rows.filter((r) => picked.includes(r.field))
            .map((r) => r.label.toLowerCase()).join(", ")}`}
        </button>
      )}
      <button
        type="button"
        className="wk-btn wk-btn--primary"
        disabled={busy || (type === "EDIT" && picked.length === 0)}
        onClick={() => onApprove([])}
      >
        <Icon name="check" />
        {type === "REMOVE" ? "Approve removal" : "Approve all"}
      </button>
    </>
  );
}

function DuplicateOf({ request }) {
  if (!request.duplicateOf) return null;
  return (
    <div className="wk-cc-note">
      <Icon name="content_copy" size={16} />
      <span>{`Same as ${request.duplicateOf.name}, who stays on the list.`}</span>
    </div>
  );
}

// A change or a removal: what changes (Now / Asked for) or the client being removed, the
// reason, the effect on visits and the client's history. Approve all, approve some fields
// (changes only) or reject with a note.
export default function ReviewChange({
  head, detail, words, decide,
}) {
  const { request } = detail;
  const rows = changeRows(request.changes, words.area);
  const [picked, setPicked] = useState(() => rows.map((r) => r.field));
  const [note, setNote] = useState("");
  const edit = request.type === "EDIT";
  const flip = (field) => setPicked((p) => (p.includes(field)
    ? p.filter((f) => f !== field) : [...p, field]));
  const reject = () => {
    const body = rejectBody(note);
    if (!body) return decide.setError("Add a note saying why.");
    return decide.decide(body);
  };
  const approve = (fields) => decide.decide(approveBody(rows.map((r) => r.field), fields, note));
  const footer = detail.mayDecide ? (
    <DecideFooter busy={decide.busy} onReject={reject} onCancel={head.onClose}>
      <ApproveButtons
        type={request.type}
        rows={rows}
        picked={picked}
        busy={decide.busy}
        onApprove={approve}
      />
    </DecideFooter>
  ) : <CloseFooter onClose={head.onClose} />;
  return (
    <Drawer {...head} footer={footer}>
      {edit && <ChangeTable rows={rows} picked={detail.mayDecide ? picked : null} onFlip={flip} />}
      {!edit && detail.client && <Details client={detail.client} areaWord={words.area} />}
      <ReasonBlock request={request} />
      <DuplicateOf request={request} />
      <EffectNote request={request} effect={detail.effect} />
      <HistoryList history={detail.history} />
      {detail.mayDecide
        ? <NoteField request={request} value={note} onChange={setNote} />
        : <Decided request={request} />}
      <FormError message={decide.error} />
    </Drawer>
  );
}
