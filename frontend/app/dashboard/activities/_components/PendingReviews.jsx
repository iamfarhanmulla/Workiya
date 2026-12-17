"use client";

import { useState } from "react";
import Modal from "@/components/Modal";
import { EmptyState, SkeletonRows } from "@/components/DataStates";
import Paged from "@/components/Paged";
import SubmissionDetails from "./SubmissionDetails";
import { usePendingReviews } from "./useActivitiesData";
import { fmtDateTime, initials } from "./activityConfig";

function ReviewRow({ submission, onOpen }) {
  const name = submission.submittedByName;
  return (
    <tr>
      <td>
        <div className="wk-person">
          <span className="wk-avatar" aria-hidden="true">{initials(name)}</span>
          <span className="wk-person-name">{name || "—"}</span>
        </div>
      </td>
      <td className="is-primary">{submission.activityTitle || "—"}</td>
      <td>{submission.accountName || "—"}</td>
      <td className="wk-muted">{fmtDateTime(submission.submittedAtUtc)}</td>
      <td className="col-actions">
        <button
          type="button"
          className="wk-btn wk-btn--soft wk-btn--sm"
          onClick={() => onOpen(submission)}
        >
          Review
        </button>
      </td>
    </tr>
  );
}

function ReviewTable({ items, labels, onOpen }) {
  if (!items.length) {
    return (
      <EmptyState
        icon="task_alt"
        title="All caught up"
        text={`No ${labels.submissions.toLowerCase()} waiting for review.`}
      />
    );
  }
  return (
    <div className="wk-table-wrap">
      <table className="wk-table">
        <thead>
          <tr>
            <th scope="col">Submitted by</th>
            <th scope="col">{labels.activity}</th>
            <th scope="col">{labels.account}</th>
            <th scope="col">Submitted</th>
            <th scope="col" className="col-actions"><span className="wk-sr">Action</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((s) => <ReviewRow key={s.id} submission={s} onOpen={onOpen} />)}
        </tbody>
      </table>
    </div>
  );
}

// Card header (prototype "Report queue"): what the queue holds and how many are waiting.
function QueueHead({ labels, total, loading }) {
  const waiting = `${total.toLocaleString("en-IN")} waiting for review`;
  return (
    <div className="wk-card-hd">
      <div>
        <h2 className="wk-card-title">{`${labels.submissions} to review`}</h2>
        <p className="wk-card-sub">{loading ? "Loading…" : waiting}</p>
      </div>
    </div>
  );
}

// Staff queue of reports waiting for approval (GET /submissions?reviewStatus=Pending).
export default function PendingReviews({ labels, onReviewed, showToast }) {
  const {
    items, total, loading, reload,
  } = usePendingReviews();
  const [open, setOpen] = useState(null);
  const handleReviewed = (message) => {
    setOpen(null);
    reload();
    onReviewed(message);
  };

  return (
    <section className="wk-card wk-results wk-field-list" aria-label="Pending review">
      <QueueHead labels={labels} total={total} loading={loading} />
      {loading
        ? <SkeletonRows rows={4} />
        : (
          <Paged items={items}>
            {(rows) => <ReviewTable items={rows} labels={labels} onOpen={setOpen} />}
          </Paged>
        )}
      {open && (
        <Modal
          icon="rate_review"
          labelId="review-title"
          title={open.activityTitle || labels.submission}
          sub={open.accountName}
          onClose={() => setOpen(null)}
        >
          <SubmissionDetails
            submissionId={open.id}
            title={labels.submission}
            isStaff
            onReviewed={handleReviewed}
            showToast={showToast}
          />
        </Modal>
      )}
    </section>
  );
}
