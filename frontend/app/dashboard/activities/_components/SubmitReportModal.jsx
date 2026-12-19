"use client";

import { useState } from "react";
import Icon from "@/components/Icon";
import { api, getErrorMessage } from "@/lib/apiClient";
import CustomFieldInputs from "@/components/CustomFieldInputs";
import { useActivityTypes } from "@/hooks/useActivityTypes";
import { useCustomFields } from "@/hooks/useCustomFields";
import { useHasModule } from "@/hooks/useHasModule";
import Modal from "@/components/Modal";
import VisitLocation from "@/components/clientLocations/VisitLocation";
import useVisitLocation from "@/components/clientLocations/useVisitLocation";
import { LOCATION_TAG_REQUIRED } from "@/lib/clientLocations";
import CompanionPicker from "../../_components/day/CompanionPicker";
import EvidenceFields, { evidenceProblem } from "./EvidenceFields";
import useGeoCheckIn from "./useGeoCheckIn";
import { fmtDateTime } from "./activityConfig";

function LocationPicker({ geo }) {
  const { checkIn } = geo;
  return (
    <div className="wk-field">
      <span className="wk-label">Check-in</span>
      <div className="wk-actions">
        <button
          type="button"
          className="wk-btn wk-btn--secondary"
          onClick={geo.locate}
          disabled={geo.locating}
        >
          <Icon name="my_location" />
          {geo.locating ? "Locating…" : "Use my location"}
        </button>
        {checkIn && (
          <span className="wk-muted">
            {`${checkIn.latitude.toFixed(6)}, ${checkIn.longitude.toFixed(6)}`}
            {` at ${fmtDateTime(checkIn.at)}`}
          </span>
        )}
      </div>
      {geo.error && <p role="alert" className="wk-error-text">{geo.error}</p>}
    </div>
  );
}

function ReportFields({ report, setReport, fields }) {
  const set = (key) => (e) => setReport((prev) => ({ ...prev, [key]: e.target.value }));
  return (
    <>
      <div className="wk-field">
        <label htmlFor="report-notes" className="wk-label">Notes</label>
        <textarea
          id="report-notes"
          className="wk-textarea"
          rows={3}
          maxLength={3000}
          value={report.notes}
          onChange={set("notes")}
        />
      </div>
      <div className="wk-field">
        <label htmlFor="report-rating" className="wk-label">Rating</label>
        <select
          id="report-rating"
          className="wk-select"
          value={report.rating}
          onChange={set("rating")}
        >
          <option value="">— No rating —</option>
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={String(n)}>{n}</option>)}
        </select>
      </div>
      <CustomFieldInputs
        fields={fields}
        values={report.answers}
        onChange={(answers) => setReport((prev) => ({ ...prev, answers }))}
        idPrefix="report"
      />
    </>
  );
}

const BLANK_REPORT = {
  notes: "", rating: "", answers: {}, photoUrl: "", signatureUrl: "",
};

// companionIds: who came along (joint working), sent only when someone was picked.
function toBody(report, checkIn, companionIds = []) {
  const body = {
    notes: report.notes.trim() || null,
    rating: report.rating ? Number(report.rating) : null,
    answers: report.answers,
    photoUrl: report.photoUrl.trim() || null,
    signatureUrl: report.signatureUrl.trim() || null,
  };
  if (companionIds.length) body.companionIds = companionIds;
  if (checkIn) {
    body.checkInAtUtc = checkIn.at;
    body.checkInLatitude = checkIn.latitude;
    body.checkInLongitude = checkIn.longitude;
    body.checkOutAtUtc = new Date().toISOString();
  }
  return body;
}

// The client-side version of the type's rules: check-in, photo and signature.
function reportProblem(activityType, report, checkIn) {
  if (activityType?.requiresCheckIn && !checkIn) {
    return "This visit needs a check-in. Use your location first.";
  }
  return evidenceProblem(activityType, report);
}

// "Who came with you?": colleagues on the visit (joint working), part of daily reports.
function Companions({ show, value, onChange }) {
  if (!show) return null;
  return (
    <CompanionPicker
      id="report-companions"
      label="Who came with you?"
      value={value}
      onChange={onChange}
      help="Joint working is recorded for them too."
    />
  );
}

function useSubmitReport(activity, activityType, {
  labels, onSubmitted, showToast,
}) {
  const geo = useGeoCheckIn();
  const loc = useVisitLocation(activity, geo.checkIn);
  const [report, setReport] = useState(BLANK_REPORT);
  const [companionIds, setCompanionIds] = useState([]);
  const [saving, setSaving] = useState(false);

  async function submit() {
    const problem = reportProblem(activityType, report, geo.checkIn);
    if (problem) {
      showToast(problem, "warning");
      return;
    }
    setSaving(true);
    try {
      const body = toBody(report, geo.checkIn, companionIds);
      await api.post(`/activities/${activity.id}/submissions`, body);
      onSubmitted(`${labels.submission} submitted.`);
    } catch (err) {
      // MUST tag: the server refuses the report until the client's location is tagged.
      if (err?.response?.data?.errorCode === LOCATION_TAG_REQUIRED) loc.requireTag();
      showToast(getErrorMessage(err, "Submit failed."), "error");
      setSaving(false);
    }
  }
  return {
    geo, loc, report, setReport, companionIds, setCompanionIds, saving, submit,
  };
}

export default function SubmitReportModal({
  activity, labels, onClose, onSubmitted, showToast,
}) {
  const { fields } = useCustomFields("SUBMISSION", activity.companyId);
  const { types } = useActivityTypes(activity.companyId);
  const activityType = types.find((t) => t.id === activity.activityTypeId);
  const withCompanions = useHasModule()("DAILY_REPORTS");
  const {
    geo, loc, report, setReport, companionIds, setCompanionIds, saving, submit,
  } = useSubmitReport(activity, activityType, { labels, onSubmitted, showToast });

  const footer = (
    <>
      <button type="button" className="wk-btn wk-btn--secondary" onClick={onClose}>Cancel</button>
      <button type="button" className="wk-btn wk-btn--primary" onClick={submit} disabled={saving}>
        <Icon name="send" />
        {saving ? "Submitting…" : "Submit"}
      </button>
    </>
  );
  return (
    <Modal
      icon="task_alt"
      labelId="report-title"
      title={`Submit ${labels.submission.toLowerCase()}`}
      sub={activity.title}
      onClose={onClose}
      footer={footer}
    >
      <LocationPicker geo={geo} />
      <VisitLocation activity={activity} checkIn={geo.checkIn} loc={loc} showToast={showToast} />
      <Companions show={withCompanions} value={companionIds} onChange={setCompanionIds} />
      <EvidenceFields activityType={activityType} report={report} setReport={setReport} />
      <ReportFields report={report} setReport={setReport} fields={fields || []} />
    </Modal>
  );
}
