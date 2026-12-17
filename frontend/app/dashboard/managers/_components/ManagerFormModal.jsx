"use client";

import { useState } from "react";
import { api, getErrorMessage } from "@/lib/apiClient";
import Modal, { ModalFooter } from "@/components/Modal";
import FormError from "@/components/FormError";
import { SelectField, TextField } from "@/components/FormFields";
import PlacementFields from "@/components/people/PlacementFields";
import ReportsToField from "@/components/people/ReportsToField";
import PersonCompanyField, {
  changeOf, useChoosesCompany,
} from "@/components/people/PersonCompanyField";
import { useTakenErrors } from "@/components/people/takenErrors";
import { suggestPassword } from "@/components/invites/TempPasswordField";
import AdminPasswordInput, { TempPasswordNotice } from "@/components/invites/AdminPasswordInput";
import {
  EMPTY_FORM, formProblem, toBody, toForm,
} from "./managerForm";

const STATUS_OPTIONS = [{ value: 1, label: "Active" }, { value: 0, label: "Inactive" }];
// Fields the API can refuse as already used in the company.
const UNIQUE_FIELD_IDS = { email: "manager-email" };

function useManagerForm({ manager, onSaved, showToast }) {
  const [form, setForm] = useState(() => (
    manager ? toForm(manager) : { ...EMPTY_FORM, password: suggestPassword() }
  ));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const taken = useTakenErrors(UNIQUE_FIELD_IDS);
  const isEdit = Boolean(manager);
  const set = (key) => (value) => {
    setForm((f) => ({ ...f, ...changeOf(key, value) }));
    taken.clearField(key);
  };

  async function save() {
    const problem = formProblem(form, isEdit);
    setError(problem);
    taken.clearAll();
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
      if (taken.showTaken(err)) return;
      const message = getErrorMessage(err, "Failed to save.");
      setError(message);
      if (!err.response) showToast(message, "error");
    } finally {
      setSaving(false);
    }
  }

  return {
    form, set, save, saving, error, isEdit, fieldErrors: taken.fieldErrors,
  };
}

// Company first, then who the manager reports to: the company admin (chosen by default and
// fixed when there is only one), or a higher manager when the company uses team levels.
function CompanyAndBoss({
  form, set, companies, selfId,
}) {
  const chooses = useChoosesCompany();
  return (
    <div className="wk-form-row">
      <PersonCompanyField
        id="manager-company"
        companies={companies}
        value={form.companyId}
        onChange={set("companyId")}
      />
      <ReportsToField
        id="manager-reports-to"
        forRole="MANAGER"
        companyId={chooses ? form.companyId : null}
        personId={selfId ?? null}
        value={form.managerId}
        onChange={set("managerId")}
        enabled={!chooses || Boolean(form.companyId)}
      />
    </div>
  );
}

function ManagerFields({
  form, set, isEdit, companies, showToast, selfId, fieldErrors,
}) {
  const text = (key, id, label, extra = {}) => (
    <TextField id={id} label={label} value={form[key]} onChange={set(key)} {...extra} />
  );
  return (
    <>
      <CompanyAndBoss form={form} set={set} companies={companies} selfId={selfId} />
      <div className="wk-form-row">
        {text("firstName", "manager-first-name", "First name", { required: !isEdit })}
        {text("lastName", "manager-last-name", "Last name")}
      </div>
      {text("email", "manager-email", "Email address", {
        type: "email", required: true, error: fieldErrors.email,
      })}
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
      <SelectField
        id="manager-status"
        label="Status"
        options={STATUS_OPTIONS}
        value={form.isActive}
        onChange={(v) => set("isActive")(Number(v))}
      />
      <PlacementFields kind="manager" form={form} set={set} idPrefix="manager" />
    </>
  );
}

// Add (manager = null) or edit a manager. Saving reloads the list through onSaved(message).
export default function ManagerFormModal({
  manager, companies, onClose, onSaved, showToast,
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
        fieldErrors={managerForm.fieldErrors}
        selfId={manager?.Id}
      />
      {!isEdit && <TempPasswordNotice />}
    </Modal>
  );
}
