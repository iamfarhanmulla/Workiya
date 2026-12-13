"use client";

import { useState } from "react";
import Modal, { ModalFooter } from "@/components/Modal";
import FormError from "@/components/FormError";
import { api, getErrorMessage } from "@/lib/apiClient";
import { goTo } from "@/lib/navigate";

const MIN_REASON = 5;

// Starts the view after a reason; a full page load follows, so the whole app shows the admin's
// view.
function useViewAs(company) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function start() {
    if (reason.trim().length < MIN_REASON) {
      setError("Say why you are viewing (5 characters or more).");
      return;
    }
    setBusy(true);
    try {
      await api.post(`/companies/${company.Id}/view-as`, { reason: reason.trim() });
      goTo("/dashboard");
    } catch (err) {
      setError(getErrorMessage(err, "Could not open the view."));
      setBusy(false);
    }
  }
  return {
    reason, setReason, error, busy, start,
  };
}

function ReasonField({ value, onChange }) {
  return (
    <div className="wk-field">
      <label className="wk-label" htmlFor="view-as-reason">
        Why are you viewing?
        <span className="wk-req" aria-hidden="true">*</span>
      </label>
      <textarea
        id="view-as-reason"
        className="wk-textarea"
        rows={3}
        maxLength={200}
        required
        placeholder="e.g. The admin asked for help with the client import"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className="wk-help">Saved in the audit log with the start and end of the view.</span>
    </div>
  );
}

// "View as admin": see the company exactly as its Company Admin does, read-only, 30 minutes.
export default function ViewAsModal({ company, onClose }) {
  const view = useViewAs(company);
  return (
    <Modal
      icon="visibility"
      title="View as admin"
      sub={`See ${company.Name} exactly as its Company Admin does.`}
      labelId="view-as-title"
      size="sm"
      onClose={onClose}
      footer={(
        <ModalFooter
          onCancel={onClose}
          onSubmit={view.start}
          busy={view.busy}
          icon="visibility"
          label="Start viewing"
          busyLabel="Opening…"
        />
      )}
    >
      <FormError message={view.error} />
      <ReasonField value={view.reason} onChange={view.setReason} />
      <div className="wk-banner wk-banner--warning" role="note">
        <span className="material-symbols-outlined" aria-hidden="true">lock</span>
        <span>Read-only for 30 minutes: nothing can be added, changed or deleted.</span>
      </div>
    </Modal>
  );
}
