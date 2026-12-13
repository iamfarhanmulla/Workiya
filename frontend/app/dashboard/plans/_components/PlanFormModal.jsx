"use client";

import { useState } from "react";
import Modal, { ModalFooter } from "@/components/Modal";
import FormError from "@/components/FormError";
import { TextField } from "@/components/FormFields";
import { getErrorMessage } from "@/lib/apiClient";
import { savePlan } from "@/lib/plans";

function toForm(plan) {
  return {
    name: plan?.name ?? "",
    description: plan?.description ?? "",
    pricePerUser: plan?.pricePerUser ?? "",
    userLimit: plan?.userLimit ?? "",
    modules: plan?.modules ?? [],
    isActive: plan?.isActive ?? true,
  };
}

const numberOrNull = (value) => (value === "" || value === null ? null : Number(value));

// Problem with the form, or "" when it can be saved.
export function planProblem(form) {
  if (!form.name.trim()) return "Plan name is required.";
  const price = numberOrNull(form.pricePerUser);
  if (price !== null && (Number.isNaN(price) || price < 0)) return "Enter a price of 0 or more.";
  const limit = numberOrNull(form.userLimit);
  if (limit !== null && (!Number.isInteger(limit) || limit < 1)) {
    return "Enter a user limit of 1 or more, or leave it empty for unlimited.";
  }
  return "";
}

export function toBody(form, isEdit) {
  return {
    name: form.name.trim(),
    description: form.description.trim() || null,
    pricePerUser: numberOrNull(form.pricePerUser),
    userLimit: numberOrNull(form.userLimit),
    modules: form.modules,
    ...(isEdit ? { isActive: form.isActive } : {}),
  };
}

function ModuleChecks({
  modules, groups, value, onChange,
}) {
  const toggle = (key, on) => onChange(on ? [...value, key] : value.filter((k) => k !== key));
  return groups.filter((g) => g.key !== "CORE").map((group) => (
    <fieldset key={group.key} className="wk-fieldset">
      <legend className="wk-form-heading">{group.label}</legend>
      <div className="wk-check-grid">
        {modules.filter((m) => m.group === group.key).map((m) => (
          <label key={m.key} className="wk-check" htmlFor={`plan-module-${m.key}`}>
            <input
              id={`plan-module-${m.key}`}
              type="checkbox"
              checked={value.includes(m.key)}
              onChange={(e) => toggle(m.key, e.target.checked)}
            />
            {m.comingSoon ? `${m.name} (coming soon)` : m.name}
          </label>
        ))}
      </div>
    </fieldset>
  ));
}

function usePlanForm(plan, onSaved) {
  const [form, setForm] = useState(() => toForm(plan));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isEdit = Boolean(plan);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  async function save() {
    const problem = planProblem(form);
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      await savePlan(plan?.id, toBody(form, isEdit));
      onSaved(isEdit ? "Plan saved." : "Plan added.");
    } catch (err) {
      setError(getErrorMessage(err, "Could not save the plan."));
      setBusy(false);
    }
  }
  return {
    form, set, save, error, busy, isEdit,
  };
}

// Adds or edits a plan. Editing changes new companies and companies moved or reset to the
// plan; running companies keep their own modules.
export default function PlanFormModal({
  plan, catalog, onClose, onSaved,
}) {
  const {
    form, set, save, error, busy, isEdit,
  } = usePlanForm(plan, onSaved);
  return (
    <Modal
      icon="workspace_premium"
      title={isEdit ? `Edit ${plan.name}` : "New plan"}
      sub="Changes apply to new companies and to companies moved or reset to this plan."
      labelId="plan-form-title"
      size="lg"
      onClose={onClose}
      footer={<ModalFooter onCancel={onClose} onSubmit={save} busy={busy} label="Save plan" />}
    >
      <FormError message={error} />
      <PlanFields form={form} set={set} />
      <p className="wk-help">People, clients and visits are in every plan.</p>
      <ModuleChecks
        modules={catalog.modules}
        groups={catalog.groups}
        value={form.modules}
        onChange={set("modules")}
      />
      {isEdit && (
        <label className="wk-check" htmlFor="plan-active" style={{ marginTop: 12 }}>
          <input
            id="plan-active"
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => set("isActive")(e.target.checked)}
          />
          Offer this plan for new companies
        </label>
      )}
    </Modal>
  );
}

// Name, description, price and user limit.
function PlanFields({ form, set }) {
  return (
    <>
      <div className="wk-form-row">
        <TextField
          id="plan-name"
          label="Plan name"
          required
          value={form.name}
          onChange={set("name")}
        />
        <TextField
          id="plan-description"
          label="Short description"
          value={form.description}
          onChange={set("description")}
        />
      </div>
      <div className="wk-form-row">
        <TextField
          id="plan-price"
          label="Price per user a month (₹)"
          type="number"
          value={form.pricePerUser}
          onChange={set("pricePerUser")}
          hint="Shown only; there is no billing yet."
        />
        <TextField
          id="plan-limit"
          label="User limit"
          type="number"
          value={form.userLimit}
          onChange={set("userLimit")}
          hint="Leave empty for unlimited."
        />
      </div>
    </>
  );
}
