"use client";

import Icon from "@/components/Icon";
import { RequestStatus } from "@/components/clientChanges/RequestBits";
import { answerLine } from "@/lib/clientChanges";
import { effectText, historyLines } from "./reviewModel";

// Pieces shared by the two review drawers.

export const firstName = (person) => (person?.name || "").split(" ")[0] || "them";

// The person's reason in their words.
export function ReasonBlock({ request }) {
  const text = [request.removalReason, request.reason].filter(Boolean).join(": ");
  if (!text) return null;
  return (
    <div className="wk-cc-reason">
      <b>{`${firstName(request.requestedBy)}'s reason: `}</b>
      {`"${text}"`}
    </div>
  );
}

export function NoteField({ request, value, onChange }) {
  return (
    <div className="wk-field">
      <label className="wk-label" htmlFor="cc-review-note">
        {`Note to ${firstName(request.requestedBy)}`}
        <span className="wk-muted"> (required when rejecting)</span>
      </label>
      <textarea
        id="cc-review-note"
        className="wk-textarea"
        rows={2}
        maxLength={500}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export function EffectNote({ request, effect }) {
  const text = effectText(request, effect);
  if (!text) return null;
  return (
    <div className="wk-cc-note">
      <Icon name="calendar_month" size={16} />
      <span>
        <b>Effect: </b>
        {text}
      </span>
    </div>
  );
}

export function HistoryList({ history }) {
  return (
    <div className="wk-cc-fs">
      <span className="wk-label">Recent history</span>
      <ul className="wk-cc-hist">
        {historyLines(history).map((line) => (
          <li key={line.text}>
            <Icon name={line.icon} size={14} />
            <span>{line.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Reject on the left; Cancel and the approve buttons (children) on the right.
export function DecideFooter({
  busy, onReject, onCancel, children,
}) {
  return (
    <>
      <button
        type="button"
        className="wk-btn wk-btn--ghost wk-btn--ghost-danger"
        disabled={busy}
        onClick={onReject}
      >
        <Icon name="close" />
        Reject
      </button>
      <span className="wk-tp-sp" />
      <button type="button" className="wk-btn wk-btn--secondary" onClick={onCancel}>Cancel</button>
      {children}
    </>
  );
}

export function CloseFooter({ onClose }) {
  return (
    <>
      <span className="wk-tp-sp" />
      <button type="button" className="wk-btn wk-btn--secondary" onClick={onClose}>Close</button>
    </>
  );
}

// Shown instead of the decide buttons once a request is decided (or not this person's).
export function Decided({ request }) {
  const answer = answerLine(request);
  return (
    <div className="wk-cc-note">
      <Icon name="info" size={16} />
      <span>
        <RequestStatus status={request.status} />
        {answer && ` ${answer}`}
        {request.decisionNote && <q>{` ${request.decisionNote}`}</q>}
      </span>
    </div>
  );
}

// The asked details of a new client (no possible duplicate to compare with).
export function Details({ client, areaWord }) {
  const rows = [
    ["Type", client.clientTypeName], ["Category", client.categoryName], [areaWord, client.areaName],
    ["Mobile", client.phoneNumber], ["Email", client.email],
    ["Address", [client.address, client.city].filter(Boolean).join(", ")],
  ].filter(([, v]) => v);
  if (!rows.length) return null;
  return (
    <dl className="wk-cc-cmp wk-cc-details">
      {rows.map(([k, v], i) => [
        <dt key={`${k}-k`} className={`k${i === rows.length - 1 ? " is-last" : ""}`}>{k}</dt>,
        <dd key={`${k}-v`} className={i === rows.length - 1 ? "is-last" : undefined}>{v}</dd>,
      ])}
    </dl>
  );
}
