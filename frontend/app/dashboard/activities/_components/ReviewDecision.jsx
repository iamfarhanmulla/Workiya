"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { api, getErrorMessage } from "@/lib/apiClient";
import { SectionTitle } from "./DetailRow";

function DecisionButton({
  tone, icon, busy, onClick, children,
}) {
  return (
    <button type="button" className={`wk-btn wk-btn--${tone}`} disabled={busy} onClick={onClick}>
      <Icon name={icon} />
      {children}
    </button>
  );
}

// The reviewer's decision on a pending report (prototype "Your decision"): an optional note,
// then Reject or Approve (PATCH /submissions/:id/review).
export default function ReviewDecision({ submission, onReviewed, showToast }) {
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  async function review(status) {
    setBusy(true);
    try {
      await api.patch(`/submissions/${submission.id}/review`, {
        status, comment: comment.trim() || null,
      });
      onReviewed(status === "Approved" ? "Report approved." : "Report rejected.");
    } catch (err) {
      showToast(getErrorMessage(err, "Review failed."), "error");
      setBusy(false);
    }
  }

  return (
    <div className="wk-sub-decision">
      <SectionTitle>Your decision</SectionTitle>
      <div className="wk-field">
        <label htmlFor="review-comment" className="wk-label">Review comment</label>
        <textarea
          id="review-comment"
          className="wk-textarea"
          rows={3}
          placeholder="Optional note, shown with the report"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </div>
      <div className="wk-sub-decision-btns">
        <DecisionButton
          tone="danger-soft"
          icon="close"
          busy={busy}
          onClick={() => review("Rejected")}
        >
          Reject
        </DecisionButton>
        <DecisionButton tone="primary" icon="check" busy={busy} onClick={() => review("Approved")}>
          Approve
        </DecisionButton>
      </div>
    </div>
  );
}
