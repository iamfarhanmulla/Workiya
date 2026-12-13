"use client";

import { useState } from "react";
import Modal, { ModalFooter } from "@/components/Modal";
import FormError from "@/components/FormError";
import { SelectField, TextField } from "@/components/FormFields";
import { getErrorMessage } from "@/lib/apiClient";
import { LEVELS, ROLE_TARGETS, saveAnnouncement } from "@/lib/system";

// datetime-local wants "2026-12-20T09:00" in local time.
const toLocal = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const toIso = (local) => (local ? new Date(local).toISOString() : null);

function toForm(a) {
  return {
    title: a?.title ?? "",
    body: a?.body ?? "",
    level: a?.level ?? "INFO",
    companyIds: a?.companyIds ?? [],
    roleCodes: a?.roleCodes ?? [],
    startsAt: toLocal(a?.startsAt),
    endsAt: toLocal(a?.endsAt),
    isActive: a?.isActive ?? true,
  };
}

export function formProblem(form) {
  if (!form.title.trim()) return "Add a title.";
  if (!form.body.trim()) return "Add the message.";
  if (form.startsAt && form.endsAt && new Date(form.endsAt) <= new Date(form.startsAt)) {
    return "The end must be after the start.";
  }
  return "";
}

export const toBody = (form) => ({
  ...form, startsAt: toIso(form.startsAt), endsAt: toIso(form.endsAt),
});

function useAnnouncementForm(announcement, onSaved) {
  const [form, setForm] = useState(() => toForm(announcement));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const toggle = (key, value, on) => setForm((f) => ({
    ...f, [key]: on ? [...f[key], value] : f[key].filter((v) => v !== value),
  }));
  async function save() {
    const problem = formProblem(form);
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      await saveAnnouncement(announcement?.id, toBody(form));
      onSaved(announcement ? "Announcement saved." : "Announcement published.");
    } catch (err) {
      setError(getErrorMessage(err, "Could not save the announcement."));
      setBusy(false);
    }
  }
  return {
    form, set, toggle, error, busy, save,
  };
}

function Checks({
  legend, options, chosen, onToggle, hint,
}) {
  return (
    <fieldset className="wk-fieldset">
      <legend className="wk-form-heading">{legend}</legend>
      <p className="wk-help">{hint}</p>
      <div className="wk-check-grid">
        {options.map((o) => (
          <label key={o.value} className="wk-check" htmlFor={`${legend}-${o.value}`}>
            <input
              id={`${legend}-${o.value}`}
              type="checkbox"
              checked={chosen.includes(o.value)}
              onChange={(e) => onToggle(o.value, e.target.checked)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function BodyField({ value, onChange }) {
  return (
    <div className="wk-field">
      <label className="wk-label" htmlFor="ann-body">
        Message
        <span className="wk-req" aria-hidden="true">*</span>
      </label>
      <textarea
        id="ann-body"
        className="wk-textarea"
        rows={3}
        maxLength={1000}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

const LEVEL_OPTIONS = Object.entries(LEVELS).map(([value, l]) => ({ value, label: l.label }));

function WhenFields({ form, set }) {
  return (
    <>
      <div className="wk-form-row">
        <SelectField
          id="ann-level"
          label="Level"
          value={form.level}
          onChange={set("level")}
          options={LEVEL_OPTIONS}
        />
        <label className="wk-check wk-check--inline" htmlFor="ann-active">
          <input
            id="ann-active"
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => set("isActive")(e.target.checked)}
          />
          Show it (untick to pause)
        </label>
      </div>
      <div className="wk-form-row">
        <TextField
          id="ann-start"
          label="From"
          type="datetime-local"
          value={form.startsAt}
          onChange={set("startsAt")}
          hint="Empty: right away"
        />
        <TextField
          id="ann-end"
          label="Until"
          type="datetime-local"
          value={form.endsAt}
          onChange={set("endsAt")}
          hint="Empty: until you pause it"
        />
      </div>
    </>
  );
}

function Fields({ f, companies }) {
  const { form, set, toggle } = f;
  return (
    <>
      <TextField id="ann-title" label="Title" required value={form.title} onChange={set("title")} />
      <BodyField value={form.body} onChange={set("body")} />
      <WhenFields form={form} set={set} />
      <Checks
        legend="Roles"
        hint="None ticked: everyone."
        options={ROLE_TARGETS}
        chosen={form.roleCodes}
        onToggle={(v, on) => toggle("roleCodes", v, on)}
      />
      <Checks
        legend="Companies"
        hint="None ticked: every company."
        options={companies.map((c) => ({ value: c.Id, label: c.Name }))}
        chosen={form.companyIds}
        onToggle={(v, on) => toggle("companyIds", v, on)}
      />
    </>
  );
}

// Adds or edits an announcement: shown as a banner to the chosen people between the dates.
export default function AnnouncementModal({
  announcement, companies, onClose, onSaved,
}) {
  const f = useAnnouncementForm(announcement, onSaved);
  return (
    <Modal
      icon="campaign"
      title={announcement ? "Edit announcement" : "New announcement"}
      sub="Shown as a banner in the app; each person can close it."
      labelId="announcement-title"
      size="lg"
      onClose={onClose}
      footer={(
        <ModalFooter
          onCancel={onClose}
          onSubmit={f.save}
          busy={f.busy}
          icon="campaign"
          label="Save"
        />
      )}
    >
      <FormError message={f.error} />
      <Fields f={f} companies={companies} />
    </Modal>
  );
}
