"use client";

import { useState } from "react";
import { api, getErrorMessage } from "@/lib/apiClient";
import Modal, { ModalFooter } from "@/components/Modal";
import FormError from "@/components/FormError";
import { SelectField, TextField } from "@/components/FormFields";
import { suggestPassword } from "@/components/invites/TempPasswordField";
import AdminPasswordInput, { TempPasswordNotice } from "@/components/invites/AdminPasswordInput";
import PlacementFields from "@/components/people/PlacementFields";
import {
  EMPTY_FORM, formProblem, managerLabel, toBody, toForm,
} from "./employeeForm";

const STATUS_OPTIONS = [{ value: 1, label: "Active" }, { value: 0, label: "Inactive" }];

function useEmployeeForm({ employee, onSaved, showToast }) {
  const [form, setForm] = useState(() => (
    employee ? toForm(employee) : { ...EMPTY_FORM, password: suggestPassword() }
  ));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isEdit = Boolean(employee);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  async function save() {
    const problem = formProblem(form, isEdit);
    setError(problem);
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

function AssignmentFields({
  form, set, companies, managers,
}) {
  return (
    <div className="wk-form-row">
      <SelectField
        id="employee-company"
        label="Company"
        placeholder="Select company…"
        options={companies.map((c) => ({ value: c.Id, label: c.Name }))}
        value={form.companyId}
        onChange={set("companyId")}
      />
      <SelectField
        id="employee-manager"
        label="Manager"
        placeholder="Select manager…"
        options={managers.map((m) => ({ value: m.Id, label: managerLabel(m) }))}
        value={form.managerId}
        onChange={set("managerId")}
      />
    </div>
  );
}

function EmployeeFields({
  form, set, isEdit, companies, managers, showToast,
}) {
  const text = (key, id, label, extra = {}) => (
    <TextField id={id} label={label} value={form[key]} onChange={set(key)} {...extra} />
  );
  return (
    <>
      <div className="wk-form-row">
        {text("firstName", "employee-first-name", "First name", { placeholder: "John" })}
        {text("lastName", "employee-last-name", "Last name", { placeholder: "Doe" })}
      </div>
      {text("email", "employee-email", "Email address", {
        type: "email", required: true, placeholder: "employee@company.com",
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
      <AssignmentFields form={form} set={set} companies={companies} managers={managers} />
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
  employee, companies, managers, onClose, onSaved, showToast,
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
        managers={managers}
        showToast={showToast}
      />
      {!isEdit && <TempPasswordNotice />}
    </Modal>
  );
}
