"use client";

import { useState } from "react";
import Modal, { ModalFooter } from "@/components/Modal";
import { SelectField } from "@/components/FormFields";
import usePlanOptions from "@/hooks/usePlanOptions";
import { priceLabel, userLimitLabel } from "@/lib/plans";

// Moves the company to another plan. Its modules become the new plan's.
export function ChangePlanModal({
  current, onSave, onClose, busy,
}) {
  const plans = usePlanOptions();
  const [code, setCode] = useState(current);
  const chosen = plans.find((p) => p.code === code);
  return (
    <Modal
      icon="workspace_premium"
      title="Change plan"
      sub="The company's modules become the new plan's."
      labelId="change-plan-title"
      size="sm"
      onClose={onClose}
      footer={(
        <ModalFooter
          onCancel={onClose}
          onSubmit={() => onSave(code)}
          busy={busy}
          icon="check"
          label="Change plan"
          busyLabel="Changing…"
        />
      )}
    >
      <SelectField
        id="new-plan"
        label="Plan"
        value={code}
        onChange={setCode}
        options={plans.map((p) => ({ value: p.code, label: p.name }))}
      />
      {chosen && (
        <p className="wk-help">
          {`${priceLabel(chosen)} per user a month · ${userLimitLabel(chosen)}`}
        </p>
      )}
      <div className="wk-banner wk-banner--warning" role="note">
        <span className="material-symbols-outlined" aria-hidden="true">warning</span>
        <span>Modules added or removed only for this company go back to the plan.</span>
      </div>
    </Modal>
  );
}

export function ResetModal({
  planName, onConfirm, onClose, busy,
}) {
  return (
    <Modal
      icon="restart_alt"
      title="Reset to plan defaults?"
      sub={`Every module goes back to what the ${planName} plan includes.`}
      labelId="reset-modules-title"
      size="sm"
      onClose={onClose}
      footer={(
        <ModalFooter
          onCancel={onClose}
          onSubmit={onConfirm}
          busy={busy}
          icon="restart_alt"
          label="Reset"
          busyLabel="Resetting…"
        />
      )}
    />
  );
}
