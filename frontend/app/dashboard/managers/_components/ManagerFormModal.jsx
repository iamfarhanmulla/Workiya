"use client";

import { useState } from "react";
import { api, getErrorMessage } from "@/lib/apiClient";
import Modal, { ModalFooter } from "@/components/Modal";
import FormError from "@/components/FormError";
import { SelectField, TextField } from "@/components/FormFields";
import PlacementFields from "@/components/people/PlacementFields";
import { useCompanySetup } from "@/hooks/useCompanySetup";
import { suggestPassword } from "@/components/invites/TempPasswordField";
import AdminPasswordInput, { TempPasswordNotice } from "@/components/invites/AdminPasswordInput";
import {
  EMPTY_FORM, formProblem, managerName, toBody, toForm,
} from "./managerForm";

const STATUS_OPTIONS = [{ value: 1, label: "Active" }, { value: 0, label: "Inactive" }];

function useManagerForm({ manager, onSaved, showToast }) {
  const [form, setForm] = useState(() => (
    manager ? toForm(manager) : { ...EMPTY_FORM, password: suggestPassword() }
  ));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isEdit = Boolean(manager);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  async function save() {
    const problem = formProblem(form, isEdit);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      const body = toBody(form, isEdit);
      const res = isEdit
        ? await api.put(`/managers/${manager.Id}`, body)
        : await api.post("/managers", body);
      if (!res.data?.success) {
        setError(res.data?.message || "Failed to save.");
        return;
      }
      onSaved(isEdit ? "Manager updated successfully!" : "Manager created successfully!");
    } catch (err) {
      const message = getErrorMessage(err, "Failed to save.");
      setError(message);
      if (!err.response) showToast(message, "error");
    } finally {
      setSaving(false);
    }
  }

  return {
    form, set, save, saving, error, isEdit,
  };
}

// Managers can report to another manager when the company uses team levels.
function ReportsTo({
  form, set, managers, selfId,
}) {
  const { features } = useCompanySetup();
  if (!features.teamLevels) return null;
  const options = managers.filter((m) => m.Id !== selfId && m.IsActive)
    .map((m) => ({ value: m.Id, label: managerName(m) }));
  return (
    <SelectField
      id="manager-reports-to"
      label="Reports to"
      placeholder="Directly under admin"
      options={options}
      value={form.managerId}
      onChange={set("managerId")}
    />
  );
}

function ManagerFields({
  form, set, isEdit, companies, showToast, managers, selfId,
}) {
  const text = (key, id, label, extra = {}) => (
    <TextField id={id} label={label} value={form[key]} onChange={set(key)} {...extra} />
  );
  return (
    <>
      <div className="wk-form-row">
        {text("firstName", "manager-first-name", "First name")}
        {text("lastName", "manager-last-name", "Last name")}
      </div>
      {text("email", "manager-email", "Email address", { type: "email", required: true })}
      {text("phoneNumber", "manager-phone", "Phone", {
        type: "tel", placeholder: "+91 98765 43210",
      })}
      <AdminPasswordInput
        id="manager-password"
        isEdit={isEdit}
        value={form.password}
        onChange={set("password")}
        showToast={showToast}
      />
      <div className="wk-form-row">
        <SelectField
          id="manager-company"
          label="Company"
          placeholder="Select company…"
          options={companies.map((c) => ({ value: c.Id, label: c.Name }))}
          value={form.companyId}
          onChange={set("companyId")}
        />
        <SelectField
          id="manager-status"
          label="Status"
          options={STATUS_OPTIONS}
          value={form.isActive}
          onChange={(v) => set("isActive")(Number(v))}
        />
      </div>
      <ReportsTo form={form} set={set} managers={managers} selfId={selfId} />
      <PlacementFields kind="manager" form={form} set={set} idPrefix="manager" />
    </>
  );
}

// Add (manager = null) or edit a manager. Saving reloads the list through onSaved(message).
export default function ManagerFormModal({
  manager, companies, managers = [], onClose, onSaved, showToast,
}) {
  const managerForm = useManagerForm({ manager, onSaved, showToast });
  const { isEdit } = managerForm;
  const footer = (
    <ModalFooter
      onCancel={onClose}
      onSubmit={managerForm.save}
      busy={managerForm.saving}
      label={isEdit ? "Update manager" : "Add manager"}
    />
  );
  return (
    <Modal
      icon={isEdit ? "edit" : "key"}
      labelId="manager-form-title"
      title={isEdit ? "Edit manager" : "Add with temporary password"}
      sub={isEdit ? `Editing ${manager.Email}` : "For staff who can't open email right now"}
      onClose={onClose}
      footer={footer}
    >
      <FormError message={managerForm.error} />
      <ManagerFields
        form={managerForm.form}
        set={managerForm.set}
        isEdit={isEdit}
        companies={companies}
        showToast={showToast}
        managers={managers}
        selfId={manager?.Id}
      />
      {!isEdit && <TempPasswordNotice />}
    </Modal>
  );
}
