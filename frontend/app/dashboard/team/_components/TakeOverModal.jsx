"use client";

import { useState } from "react";
import Modal, { ModalFooter } from "@/components/Modal";
import FormError from "@/components/FormError";
import { SelectField } from "@/components/FormFields";
import { getErrorMessage } from "@/lib/apiClient";
import { takeOver } from "@/lib/companySetup";

const label = (p) => [p.name, p.designationName, p.branchName].filter(Boolean).join(" · ");

// Hands a leaving person's areas, clients, open visits and (to a manager) their team over to
// someone else in one step.
export default function TakeOverModal({
  people, onClose, onDone, companyId,
}) {
  const field = people.filter((p) => p.roleCode !== "ADMIN");
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    if (!fromId || !toId || fromId === toId) {
      setError("Choose two different people.");
      return;
    }
    setBusy(true);
    try {
      const moved = await takeOver(Number(fromId), Number(toId), companyId);
      onDone(`Handed over: ${moved.areas} areas, ${moved.clients} clients, `
        + `${moved.visits} open visits, ${moved.reports} people.`);
    } catch (err) {
      setError(getErrorMessage(err, "Could not hand the work over."));
      setBusy(false);
    }
  };
  const options = (list) => list.map((p) => ({ value: p.id, label: label(p) }));
  return (
    <Modal
      icon="swap_horiz"
      labelId="take-over-title"
      title="Take over work"
      sub="When someone leaves or moves, their work moves in one step"
      onClose={onClose}
      footer={(
        <ModalFooter
          onCancel={onClose}
          onSubmit={save}
          busy={busy}
          label="Hand over"
          icon="swap_horiz"
        />
      )}
    >
      <FormError message={error} />
      <SelectField
        id="take-from"
        label="From (leaving or moving)"
        placeholder="Choose a person"
        options={options(field)}
        value={fromId}
        onChange={setFromId}
      />
      <SelectField
        id="take-to"
        label="To (taking over)"
        placeholder="Choose a person"
        options={options(field.filter((p) => p.isActive && String(p.id) !== String(fromId)))}
        value={toId}
        onChange={setToId}
      />
      <p className="wk-help">
        People who reported to them move only when the new person is a manager. Finished
        visits stay with whoever did them.
      </p>
    </Modal>
  );
}
