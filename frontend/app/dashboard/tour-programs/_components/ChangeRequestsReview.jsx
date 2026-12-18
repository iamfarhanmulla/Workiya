"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import PersonCell from "@/components/PersonCell";
import { LoadError, SkeletonRows } from "@/components/DataStates";
import { personSub, sentLabel } from "@/components/days/dayFormat";
import { pillClass } from "@/components/days/DayBits";
import { CHANGE_STATUS, REASON_TEXT, fmtShortDate } from "@/lib/tourPrograms";
import DeclineModal from "./DeclineModal";

// "Field work · Kalyan West · 10 clients" for one side of a change. clients: the word.
export function sideText(side, clients = "clients") {
  if (!side) return "—";
  const parts = [side.dayType, (side.areas || []).join(", ")];
  if (side.clients > 0) parts.push(`${side.clients} ${clients}`);
  return parts.filter(Boolean).join(" · ") || "—";
}

function Decided({ cr }) {
  const meta = CHANGE_STATUS[cr.status] || { label: cr.status, tone: "neutral" };
  return <span className={pillClass(meta.tone)}>{meta.label}</span>;
}

function DecideButtons({
  cr, busy, onApprove, onDecline,
}) {
  return (
    <>
      <button
        type="button"
        className="wk-btn wk-btn--secondary wk-btn--sm"
        disabled={busy}
        onClick={() => onDecline(cr)}
      >
        Decline
        <span className="wk-sr">{` ${cr.user.name}'s change`}</span>
      </button>
      <button
        type="button"
        className="wk-btn wk-btn--primary wk-btn--sm"
        disabled={busy}
        onClick={() => onApprove(cr)}
      >
        <Icon name="check" size={16} />
        Approve
        <span className="wk-sr">{` ${cr.user.name}'s change`}</span>
      </button>
    </>
  );
}

function RequestItem({
  cr, clients, busy, onApprove, onDecline,
}) {
  const reason = cr.reasonText || REASON_TEXT[cr.reasonCode];
  const pending = cr.status === "PENDING";
  return (
    <li className="wk-tpr-cr">
      <div className="wk-tpr-cr-main">
        <div className="wk-tpr-cr-who">
          <PersonCell name={cr.user.name} sub={personSub(cr.user)} />
          <span className="wk-tag">{fmtShortDate(cr.date)}</span>
        </div>
        <div className="wk-tpr-cr-what">
          <s>{sideText(cr.before, clients)}</s>
          <Icon name="arrow_forward" size={15} />
          <b>{sideText(cr.after, clients)}</b>
        </div>
        {cr.moveRemovedTo && (
          <div className="wk-muted">
            {`Removed ${clients} move to ${fmtShortDate(cr.moveRemovedTo)}`}
          </div>
        )}
        <div className="wk-tpr-cr-why">
          {[reason, cr.note && `"${cr.note}"`].filter(Boolean).join(" · ")}
        </div>
        <small className="wk-muted">{sentLabel(cr.createdAt)}</small>
      </div>
      <div className="wk-tpr-cr-btns">
        {pending && cr.canDecide
          ? <DecideButtons cr={cr} busy={busy} onApprove={onApprove} onDecline={onDecline} />
          : <Decided cr={cr} />}
      </div>
    </li>
  );
}

function Header({ crs, monthName, count }) {
  const all = crs.status === "ALL";
  return (
    <div className="wk-card-hd">
      <div>
        <h2 className="wk-card-title" id="tpr-cr-title">
          Change requests
          {!all && count > 0 && <span className="wk-count wk-count--primary">{count}</span>}
        </h2>
        <div className="wk-card-sub">
          {all
            ? `All requests on ${monthName} days`
            : "Approved days that people want to change, waiting for you"}
        </div>
      </div>
      <button
        type="button"
        className="wk-lnk wk-tpr-linkbtn"
        onClick={() => crs.setStatus(all ? "PENDING" : "ALL")}
      >
        {all ? "Waiting only" : "All requests"}
        <Icon name="arrow_forward" size={15} />
      </button>
    </div>
  );
}

// Change requests on approved plans of the month: approve in place, decline with an optional
// note. crs: useChangeRequests(); clients: the company's word for many clients.
export default function ChangeRequestsReview({ crs, monthName, clients }) {
  const [declining, setDeclining] = useState(null);
  const items = crs.data?.items || [];
  const decline = async (note) => {
    if (await crs.decide(declining.id, "DECLINE", note)) setDeclining(null);
  };
  return (
    <section className="wk-card" aria-labelledby="tpr-cr-title">
      <Header crs={crs} monthName={monthName} count={items.length} />
      {crs.error && (
        <div className="wk-card-bd">
          <LoadError what="the change requests" detail="" onRetry={crs.reload} />
        </div>
      )}
      {!crs.error && !crs.data && <SkeletonRows rows={2} />}
      {crs.data && items.length === 0 && (
        <p className="wk-card-bd wk-muted">No change requests here.</p>
      )}
      {items.length > 0 && (
        <ul className="wk-tpr-cr-list">
          {items.map((cr) => (
            <RequestItem
              key={cr.id}
              cr={cr}
              clients={clients}
              busy={crs.busyId === cr.id}
              onApprove={(c) => crs.decide(c.id, "APPROVE")}
              onDecline={setDeclining}
            />
          ))}
        </ul>
      )}
      <div className="wk-card-ft wk-muted">
        Approving updates that day&apos;s planned visits straight away. Declining keeps the
        approved day.
      </div>
      {declining && (
        <DeclineModal
          cr={declining}
          busy={crs.busyId === declining.id}
          onDecline={decline}
          onClose={() => setDeclining(null)}
        />
      )}
    </section>
  );
}
