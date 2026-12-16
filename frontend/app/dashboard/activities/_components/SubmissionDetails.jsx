"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/apiClient";
import CustomFieldValues from "@/components/CustomFieldValues";
import { useCustomFields } from "@/hooks/useCustomFields";
import { isSafeUrl } from "@/lib/safeUrl";
import { REVIEW_STATUS, StatusPill } from "@/components/status";
import DetailRow, { SectionTitle } from "./DetailRow";
import ReviewDecision from "./ReviewDecision";
import {
  fmtDate, fmtDateTime, fmtDuration, fmtTime, initials,
} from "./activityConfig";

function coords(lat, lng) {
  if (lat === null || lat === undefined || lng === null || lng === undefined) return null;
  return `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)}`;
}

function FileLink({ url, label }) {
  if (!isSafeUrl(url)) return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="wk-lnk">
      {label}
    </a>
  );
}

// Review state and when it was sent, then who sent it (prototype #mgr-rep head).
function SubmissionHead({ submission }) {
  const name = submission.submittedByName;
  const checkIn = submission.checkInAtUtc;
  return (
    <div className="wk-sub-hd">
      <div className="wk-sub-state">
        <StatusPill status={submission.reviewStatus} map={REVIEW_STATUS} />
        {submission.submittedAtUtc && (
          <span className="wk-muted">{`Sent ${fmtDateTime(submission.submittedAtUtc)}`}</span>
        )}
      </div>
      {name && (
        <div className="wk-person">
          <span className="wk-avatar wk-avatar--lg" aria-hidden="true">{initials(name)}</span>
          <div className="wk-field-name">
            <div className="wk-sub-name">{name}</div>
            <div className="wk-person-meta">
              {checkIn ? `Checked in ${fmtDate(checkIn)}` : "No check-in recorded"}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Check-in / check-out times, time spent and rating as small stat boxes (only those known).
export function visitBoxes(submission) {
  return [
    { label: "Check-in", value: fmtTime(submission.checkInAtUtc) },
    { label: "Check-out", value: fmtTime(submission.checkOutAtUtc) },
    {
      label: "Time spent",
      value: fmtDuration(submission.checkInAtUtc, submission.checkOutAtUtc),
    },
    { label: "Rating", value: submission.rating ? `${submission.rating} / 5` : null },
  ].filter((box) => box.value);
}

function VisitBoxes({ submission }) {
  const boxes = visitBoxes(submission);
  if (!boxes.length) return null;
  return (
    <div className="wk-boxes wk-sub-boxes">
      {boxes.map((box) => (
        <div key={box.label}>
          <small>{box.label}</small>
          <b>{box.value}</b>
        </div>
      ))}
    </div>
  );
}

function SubmissionBody({ submission, fields }) {
  return (
    <>
      <SubmissionHead submission={submission} />
      <VisitBoxes submission={submission} />
      <div className="wk-detail-grid">
        <DetailRow
          icon="my_location"
          label="Check-in location"
          value={coords(submission.checkInLatitude, submission.checkInLongitude)}
        />
        <DetailRow
          icon="location_on"
          label="Check-out location"
          value={coords(submission.checkOutLatitude, submission.checkOutLongitude)}
        />
      </div>
      <DetailRow icon="notes" label="Notes" value={submission.notes} />
      <div className="wk-actions">
        <FileLink url={submission.photoUrl} label="View photo" />
        <FileLink url={submission.signatureUrl} label="View signature" />
      </div>
      {fields.length > 0 && (
        <CustomFieldValues fields={fields} values={submission.answers || {}} />
      )}
      <DetailRow icon="rate_review" label="Review comment" value={submission.reviewComment} />
      <DetailRow icon="how_to_reg" label="Reviewed by" value={submission.reviewedByName} />
    </>
  );
}

function useSubmission(submissionId) {
  const [result, setResult] = useState({ id: null, submission: null, failed: false });
  useEffect(() => {
    let cancelled = false;
    api.get(`/submissions/${submissionId}`)
      .then((res) => {
        if (!cancelled) setResult({ id: submissionId, submission: res.data?.data, failed: false });
      })
      .catch(() => {
        if (!cancelled) setResult({ id: submissionId, submission: null, failed: true });
      });
    return () => {
      cancelled = true;
    };
  }, [submissionId]);
  return { ...result, loading: result.id !== submissionId };
}

export default function SubmissionDetails({
  submissionId, title, isStaff, onReviewed, showToast,
}) {
  const { submission, failed, loading } = useSubmission(submissionId);
  // A SUPER_ADMIN reads the custom fields of the submission's company.
  const { fields } = useCustomFields("SUBMISSION", submission?.companyId);
  return (
    <div className="wk-detail-section">
      <SectionTitle>{title}</SectionTitle>
      {loading && <p className="wk-muted">Loading…</p>}
      {!loading && failed && <p className="wk-error-text">Could not load the report.</p>}
      {!loading && submission && <SubmissionBody submission={submission} fields={fields || []} />}
      {!loading && submission && isStaff && submission.reviewStatus === "Pending" && (
        <ReviewDecision submission={submission} onReviewed={onReviewed} showToast={showToast} />
      )}
    </div>
  );
}
