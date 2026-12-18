"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { sentLabel } from "@/components/days/dayFormat";
import { firstName, monthLabel } from "@/lib/tourPrograms";
import { commentCount } from "@/components/tour/tourModel";

// What the reviewer said, once the plan was approved or sent back.
export function ReviewOutcome({ program }) {
  if (!program.reviewedAt && !program.reviewNote) return null;
  const by = program.reviewedBy?.name;
  return (
    <section className="wk-card" aria-labelledby="tp-reviewed-title">
      <div className="wk-card-hd">
        <h2 className="wk-card-title" id="tp-reviewed-title">Review</h2>
      </div>
      <div className="wk-card-bd wk-dr-review-done">
        <span className="wk-muted">
          {[by && `By ${by}`, program.reviewedAt && sentLabel(program.reviewedAt)]
            .filter(Boolean).join(" · ")}
        </span>
        {program.reviewNote && <p className="wk-detail-note">{program.reviewNote}</p>}
      </div>
    </section>
  );
}

function commentsLine(n) {
  if (!n) return null;
  return n === 1 ? "1 day comment goes with it." : `${n} day comments go with it.`;
}

function Buttons({ busy, note, onDecide }) {
  return (
    <div className="wk-dr-review-btns">
      <button
        type="button"
        className="wk-btn wk-btn--secondary"
        disabled={busy || !note}
        onClick={() => onDecide("SEND_BACK", note)}
      >
        <Icon name="undo" />
        Send back
      </button>
      <button
        type="button"
        className="wk-btn wk-btn--primary"
        disabled={busy}
        onClick={() => onDecide("APPROVE", note)}
      >
        <Icon name="check" />
        Approve
      </button>
    </div>
  );
}

// Note plus Send back (needs the note) and Approve. onDecide(decision, note).
export default function ReviewDecision({ program, busy, onDecide }) {
  const [note, setNote] = useState("");
  const who = firstName(program.user.name);
  const comments = commentsLine(commentCount(program));
  return (
    <section className="wk-card" aria-labelledby="tp-review-title">
      <div className="wk-card-hd">
        <h2 className="wk-card-title" id="tp-review-title">Your review</h2>
      </div>
      <div className="wk-card-bd wk-dr-review">
        <label className="wk-label" htmlFor="tp-review-note">
          {`Note for ${who} (needed when sending back)`}
        </label>
        <textarea
          id="tp-review-note"
          className="wk-textarea"
          rows={3}
          maxLength={500}
          placeholder={`What should ${who} change?`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        {comments && (
          <span className="wk-help"><Icon name="chat_bubble" size={14} />{` ${comments}`}</span>
        )}
        <Buttons busy={busy} note={note.trim()} onDecide={onDecide} />
        <span className="wk-help">
          {`Approving makes these ${program.totals.plannedVisits} visits ${who}'s plan for`
            + ` ${monthLabel(program.month, true)} and moves you to the next plan.`}
        </span>
      </div>
    </section>
  );
}
