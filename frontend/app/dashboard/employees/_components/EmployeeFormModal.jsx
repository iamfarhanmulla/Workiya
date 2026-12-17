"use client";

import { useState } from "react";
import { api, getErrorMessage } from "@/lib/apiClient";
import Modal, { ModalFooter } from "@/components/Modal";
import FormError from "@/components/FormError";
import { SelectField, TextField } from "@/components/FormFields";
import { suggestPassword } from "@/components/invites/TempPasswordField";
import AdminPasswordInput, { TempPasswordNotice } from "@/components/invites/AdminPasswordInput";
import PlacementFields from "@/components/people/PlacementFields";
import ReportsToField from "@/components/people/ReportsToField";
import PersonCompanyField, {
  changeOf, useChoosesCompany,
} from "@/components/people/PersonCompanyField";
import { useTakenErrors } from "@/components/people/takenErrors";
import {
  EMPTY_FORM, formProblem, toBody, toForm,
} from "./employeeForm";

const STATUS_OPTIONS = [{ value: 1, label: "Active" }, { value: 0, label: "Inactive" }];
// Fields the API can refuse as already used in the company.
const UNIQUE_FIELD_IDS = { email: "employee-email" };

function useEmployeeForm({ employee, onSaved, showToast }) {
  const [form, setForm] = useState(() => (
    employee ? toForm(employee) : { ...EMPTY_FORM, password: suggestPassword() }
  ));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const taken = useTakenErrors(UNIQUE_FIELD_IDS);
  const isEdit = Boolean(employee);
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
        ? await api.put(`/employees/${employee.Id}`, body)
        : await api.post("/employees", body);
      if (!res.data?.success) {
        setError(res.data?.message || "Failed to save.");
        return;
      }
      onSaved(isEdit ? "Employee updated successfully!" : "Employee created successfully!");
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

// Company first, then who the employee reports to (a manager of that company, or nobody yet).
function AssignmentFields({ form, set, companies }) {
  const chooses = useChoosesCompany();
  return (
    <div className="wk-form-row">
      <PersonCompanyField
        id="employee-company"
        companies={companies}
        value={form.companyId}
        onChange={set("companyId")}
      />
      <ReportsToField
        id="employee-manager"
        forRole="EMPLOYEE"
        companyId={chooses ? form.companyId : null}
        value={form.managerId}
        onChange={set("managerId")}
        enabled={!chooses || Boolean(form.companyId)}
      />
    </div>
  );
}

function EmployeeFields({
  form, set, isEdit, companies, showToast, fieldErrors,
}) {
  const text = (key, id, label, extra = {}) => (
    <TextField id={id} label={label} value={form[key]} onChange={set(key)} {...extra} />
  );
  return (
    <>
      <AssignmentFields form={form} set={set} companies={companies} />
      <div className="wk-form-row">
        {text("firstName", "employee-first-name", "First name", {
          placeholder: "John", required: !isEdit,
        })}
        {text("lastName", "employee-last-name", "Last name", { placeholder: "Doe" })}
      </div>
      {text("email", "employee-email", "Email address", {
        type: "email",
        required: true,
        placeholder: "employee@company.com",
        error: fieldErrors.email,
      })}
      {text("phoneNumber", "employee-phone", "Phone", {
        type: "tel", placeholder: "+91 98765 43210",
      })}
      <AdminPasswordInput
        id="employee-password"
        isEdit={isEdit}
        value={form.password}
        onChange={set("password")}
        showToast={showToast}
      />
      <PlacementFields kind="employee" form={form} set={set} idPrefix="employee" />
      <div className="wk-form-row">
        {text("displayName", "employee-display-name", "Display name", { placeholder: "John Doe" })}
        <SelectField
          id="employee-status"
          label="Status"
          options={STATUS_OPTIONS}
          value={form.isActive}
          onChange={(v) => set("isActive")(Number(v))}
        />
      </div>
    </>
  );
}

// Add (employee = null) or edit an employee. Saving reloads the list through onSaved(message).
export default function EmployeeFormModal({
  employee, companies, onClose, onSaved, showToast,
}) {
  const employeeForm = useEmployeeForm({ employee, onSaved, showToast });
  const { isEdit } = employeeForm;
  const footer = (
    <ModalFooter
      onCancel={onClose}
      onSubmit={employeeForm.save}
      busy={employeeForm.saving}
      label={isEdit ? "Update employee" : "Add employee"}
    />
  );
  return (
    <Modal
      icon={isEdit ? "edit" : "key"}
      labelId="employee-form-title"
      title={isEdit ? "Edit employee" : "Add with temporary password"}
      sub={isEdit ? `Editing ${employee.Email}` : "For staff who can't open email right now"}
      onClose={onClose}
      footer={footer}
    >
      <FormError message={employeeForm.error} />
      <EmployeeFields
        form={employeeForm.form}
        set={employeeForm.set}
        isEdit={isEdit}
        companies={companies}
        showToast={showToast}
        fieldErrors={employeeForm.fieldErrors}
      />
      {!isEdit && <TempPasswordNotice />}
    </Modal>
  );
}
