"use client";

import { useState } from "react";
import Modal, { ModalFooter } from "@/components/Modal";
import { fmtShortDate } from "@/lib/tourPrograms";

// Declines a change request; the note to the person is optional. onDecline(note).
export default function DeclineModal({
  cr, busy, onDecline, onClose,
}) {
  const [note, setNote] = useState("");
  return (
    <Modal
      icon="undo"
      title="Decline this change?"
      sub={`${cr.user.name} · ${fmtShortDate(cr.date)}. The approved day stays as it is.`}
      labelId="tpr-decline-title"
      size="sm"
      onClose={onClose}
      footer={(
        <ModalFooter
          onCancel={onClose}
          onSubmit={() => onDecline(note.trim() || null)}
          busy={busy}
          icon="close"
          label="Decline"
          busyLabel="Declining…"
        />
      )}
    >
      <div className="wk-field">
        <label className="wk-label" htmlFor="tpr-decline-note">
          {`Note for ${cr.user.name.split(" ")[0]}`}
          <span className="wk-muted"> (optional)</span>
        </label>
        <textarea
          id="tpr-decline-note"
          className="wk-textarea"
          rows={3}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
    </Modal>
  );
}
