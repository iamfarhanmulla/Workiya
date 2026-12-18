"use client";

import { useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/apiClient";
import { useTerminology } from "@/hooks/useTerminology";
import { DEFAULT_TERMINOLOGY } from "@/store/settingsSlice";
import Icon from "@/components/Icon";
import { SettingsCard, TextField } from "./FormBits";
import { TERM_KEYS, getTerminology, saveTerminology } from "./settingsApi";

const KEY_LABELS = {
  "account.singular": "Account (one)",
  "account.plural": "Accounts (many)",
  "activity.singular": "Activity (one)",
  "activity.plural": "Activities (many)",
  "submission.singular": "Submission (one)",
  "submission.plural": "Submissions (many)",
  "rep.singular": "Field person (one), e.g. Rep, MR, Agent",
  "rep.plural": "Field people (many)",
  "branch.singular": "Branch (one), e.g. HQ, Depot",
  "branch.plural": "Branches (many)",
  "area.singular": "Area (one), e.g. Beat, Zone",
  "area.plural": "Areas (many)",
  "dailyReport.singular": "Daily report (one), e.g. DCR",
  "dailyReport.plural": "Daily reports (many)",
  "tourProgram.singular": "Monthly plan (one), e.g. Tour program",
  "tourProgram.plural": "Monthly plans (many)",
};

// A key the server does not send yet (added later) starts from WorKiya's default word.
function pickLabels(source) {
  return Object.fromEntries(TERM_KEYS.map((key) => [
    key, source?.[key] || (source ? DEFAULT_TERMINOLOGY[key] : "") || "",
  ]));
}

function useCompanyLabels(companyId, notify) {
  const [labels, setLabels] = useState(() => pickLabels(null));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getTerminology(companyId)
      .then((data) => {
        if (active) setLabels(pickLabels(data));
      })
      .catch((err) => notify(getErrorMessage(err, "Failed to load labels."), "error"))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [companyId, notify]);

  return { labels, setLabels, loading };
}

function LabelInputs({ labels, disabled, onChange }) {
  return (
    <div className="wk-form-row">
      {TERM_KEYS.map((key) => (
        <TextField
          key={key}
          id={`stg-term-${key.replace(".", "-")}`}
          label={KEY_LABELS[key]}
          value={labels[key]}
          disabled={disabled}
          onChange={(v) => onChange({ ...labels, [key]: v })}
        />
      ))}
    </div>
  );
}

export default function LabelsSection({ companyId, notify }) {
  const { reload } = useTerminology(companyId);
  const { labels, setLabels, loading } = useCompanyLabels(companyId, notify);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    const trimmed = Object.fromEntries(TERM_KEYS.map((key) => [key, labels[key].trim()]));
    if (Object.values(trimmed).some((v) => !v || v.length > 100)) {
      notify("Every label is required (up to 100 characters).", "warning");
      return;
    }
    setSaving(true);
    try {
      await saveTerminology(trimmed, companyId);
      setLabels(trimmed);
      reload();
      notify("Labels saved.", "success");
    } catch (err) {
      notify(getErrorMessage(err, "Failed to save labels."), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsCard
      id="labels"
      title="Labels"
      desc="The words your company uses for accounts, visits and reports, everywhere in the app."
    >
      <div className="wk-card-bd">
        <LabelInputs labels={labels} disabled={loading} onChange={setLabels} />
      </div>
      <div className="wk-card-ft">
        <span className="wk-muted">Each label is required, up to 100 characters.</span>
        <button
          type="button"
          className="wk-btn wk-btn--primary wk-btn--sm"
          onClick={handleSave}
          disabled={saving || loading}
          aria-busy={saving}
        >
          <Icon name="save" />
          {saving ? "Saving…" : "Save labels"}
        </button>
      </div>
    </SettingsCard>
  );
}
