"use client";

import { EmptyState, LoadError, SkeletonRows } from "@/components/DataStates";
import { fmtDateTime, initials } from "../../activities/_components/activityConfig";
import { avatarTone } from "../dashboardStats";

function ReviewRow({ report }) {
  const tone = avatarTone(report.submittedBy ?? report.submittedByName);
  return (
    <li className="wk-li">
      <span className={`wk-avatar${tone ? ` wk-avatar--${tone}` : ""}`} aria-hidden="true">
        {initials(report.submittedByName)}
      </span>
      <div className="wk-li-main">
        <b>{report.accountName || report.activityTitle}</b>
        <small>{`${report.submittedByName} · ${fmtDateTime(report.submittedAtUtc)}`}</small>
      </div>
    </li>
  );
}

// The newest reports waiting for review, as list rows (prototype .li).
export default function ReviewQueue({ reviews }) {
  if (reviews.loading) return <SkeletonRows rows={3} />;
  if (reviews.failed) {
    return (
      <div className="wk-card-bd">
        <LoadError what="reports" onRetry={reviews.reload} />
      </div>
    );
  }
  if (!reviews.items.length) {
    return (
      <EmptyState icon="task_alt" title="All caught up" text="No reports are waiting for review." />
    );
  }
  return (
    <ul className="wk-card-bd wk-sd-list">
      {reviews.items.map((s) => <ReviewRow key={s.id} report={s} />)}
    </ul>
  );
}
