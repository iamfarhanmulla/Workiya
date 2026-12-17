"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { sentLabel } from "@/components/days/dayFormat";

const firstName = (name = "") => name.split(" ")[0];

// What the reviewer said, once the report was approved or sent back.
export function ReviewDone({ day }) {
  if (!day.reviewedAt && !day.reviewNote) return null;
  const by = day.reviewedBy?.name;
  return (
    <section className="wk-card" aria-labelledby="dr-reviewed-title">
      <div className="wk-card-hd">
        <h2 className="wk-card-title" id="dr-reviewed-title">Review</h2>
      </div>
      <div className="wk-card-bd wk-dr-review-done">
        <span className="wk-muted">
          {[by && `By ${by}`, day.reviewedAt && sentLabel(day.reviewedAt)]
            .filter(Boolean).join(" · ")}
        </span>
        {day.reviewNote && <p className="wk-detail-note">{day.reviewNote}</p>}
      </div>
    </section>
  );
}

// Note plus Send back (needs the note) and Approve. onDecide(decision, note).
export default function ReviewCard({ day, busy, onDecide }) {
  const [note, setNote] = useState("");
  const who = firstName(day.user.name);
  return (
    <section className="wk-card" aria-labelledby="dr-review-title">
      <div className="wk-card-hd">
        <h2 className="wk-card-title" id="dr-review-title">Your review</h2>
      </div>
      <div className="wk-card-bd wk-dr-review">
        <label className="wk-label" htmlFor="dr-review-note">
          {`Note for ${who} (needed when sending back)`}
        </label>
        <textarea
          id="dr-review-note"
          className="wk-textarea"
          rows={3}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <div className="wk-dr-review-btns">
          <button
            type="button"
            className="wk-btn wk-btn--danger-soft"
            disabled={busy || !note.trim()}
            onClick={() => onDecide("SEND_BACK", note.trim())}
          >
            <Icon name="undo" />
            Send back
          </button>
          <button
            type="button"
            className="wk-btn wk-btn--primary"
            disabled={busy}
            onClick={() => onDecide("APPROVE", note.trim())}
          >
            <Icon name="check" />
            Approve
          </button>
        </div>
        <span className="wk-help">Approving moves you to the next report.</span>
      </div>
    </section>
  );
}
