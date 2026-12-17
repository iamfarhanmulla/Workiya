"use client";

import { useState } from "react";
import { api, getErrorMessage } from "@/lib/apiClient";
import Modal, { ModalFooter } from "@/components/Modal";
import FormError from "@/components/FormError";
import { SelectField, TextField } from "@/components/FormFields";
import ReportsToField from "@/components/people/ReportsToField";
import PersonCompanyField, {
  changeOf, useChoosesCompany,
} from "@/components/people/PersonCompanyField";
import { useTakenErrors } from "@/components/people/takenErrors";
import {
  EMPTY_FORM, formProblem, toBody, toForm,
} from "./userForm";

const STATUS_OPTIONS = [{ value: 1, label: "Active" }, { value: 0, label: "Inactive" }];
// Roles that have someone to report to.
const REPORTING_ROLES = ["EMPLOYEE", "MANAGER"];
// Fields the API can refuse as already used in the company.
const UNIQUE_FIELD_IDS = { email: "user-email", username: "user-username" };

function useUserForm({
  user, onSaved, showToast, needsCompany,
}) {
  const [form, setForm] = useState(() => (user ? toForm(user) : EMPTY_FORM));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const taken = useTakenErrors(UNIQUE_FIELD_IDS);
  const isEdit = Boolean(user);
  // A new company or role means a new "Reports to": the old one may not fit.
  const set = (key) => (value) => {
    setForm((f) => ({ ...f, ...changeOf(key, value) }));
    taken.clearField(key);
  };

  async function save() {
    const problem = formProblem(form, isEdit, needsCompany);
    setError(problem);
    taken.clearAll();
    if (problem) return;
    setSaving(true);
    try {
      const body = toBody(form, isEdit);
      const res = isEdit
        ? await api.put(`/users/${user.Id}`, body)
        : await api.post("/users", body);
      if (!res.data?.success) {
        setError(res.data?.message || "Failed to save.");
        return;
      }
      onSaved(isEdit ? "User updated successfully!" : "User created successfully!");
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

// Company, then role, then who they report to (depends on the role).
function PlacementRow({
  form, set, roles, companies, needsCompany, personId,
}) {
  const hasCompany = !needsCompany || Boolean(form.companyId);
  const roleCode = roles.find((r) => String(r.Id) === String(form.roleId))?.Code;
  const roleOptions = roles
    .filter((r) => needsCompany || r.Code !== "SUPER_ADMIN")
    .map((r) => ({ value: r.Id, label: r.Name }));
  return (
    <>
      <PersonCompanyField
        id="user-company"
        companies={companies}
        value={form.companyId}
        onChange={set("companyId")}
      />
      <div className="wk-form-row">
        <SelectField
          id="user-role"
          label="Role"
          required
          placeholder={hasCompany ? "Select role…" : "Choose a company first"}
          options={roleOptions}
          value={form.roleId}
          onChange={set("roleId")}
          disabled={!hasCompany}
        />
        {REPORTING_ROLES.includes(roleCode) ? (
          <ReportsToField
            id="user-reports-to"
            forRole={roleCode}
            companyId={needsCompany ? form.companyId : null}
            personId={personId}
            value={form.managerId}
            onChange={set("managerId")}
            enabled={hasCompany}
          />
        ) : <div />}
      </div>
    </>
  );
}

function UserFields({
  form, set, isEdit, roles, companies, needsCompany, personId, fieldErrors,
}) {
  const text = (key, id, label, extra = {}) => (
    <TextField id={id} label={label} value={form[key]} onChange={set(key)} {...extra} />
  );
  return (
    <>
      <PlacementRow
        form={form}
        set={set}
        roles={roles}
        companies={companies}
        needsCompany={needsCompany}
        personId={personId}
      />
      <div className="wk-form-row">
        {text("firstName", "user-first-name", "First name", { required: !isEdit })}
        {text("lastName", "user-last-name", "Last name")}
      </div>
      {text("email", "user-email", "Email address", {
        type: "email", required: true, error: fieldErrors.email,
      })}
      <div className="wk-form-row">
        {text("username", "user-username", "Username", { error: fieldErrors.username })}
        {text("phoneNumber", "user-phone", "Phone", {
          type: "tel", placeholder: "+91 98765 43210",
        })}
      </div>
      {text("password", "user-password", isEdit ? "New password" : "Password", {
        type: "password",
        required: !isEdit,
        autoComplete: "new-password",
        hint: isEdit ? "Leave blank to keep the current password." : "At least 6 characters.",
      })}
      <div className="wk-form-row">
        {text("displayName", "user-display-name", "Display name")}
        <SelectField
          id="user-status"
          label="Status"
          options={STATUS_OPTIONS}
          value={form.isActive}
          onChange={(v) => set("isActive")(Number(v))}
        />
      </div>
    </>
  );
}

// Who is being edited: email, else display name, else username (older rows may lack an email).
function nameOf(user) {
  return user.Email || user.DisplayName || user.Username || "user";
}

// Add (user = null) or edit a user. Saving reloads the list through onSaved(message).
export default function UserFormModal({
  user, roles, companies, onClose, onSaved, showToast,
}) {
  const needsCompany = useChoosesCompany();
  const userForm = useUserForm({
    user, onSaved, showToast, needsCompany,
  });
  const footer = (
    <ModalFooter
      onCancel={onClose}
      onSubmit={userForm.save}
      busy={userForm.saving}
      label={userForm.isEdit ? "Update user" : "Add user"}
    />
  );
  return (
    <Modal
      icon={userForm.isEdit ? "edit" : "person_add"}
      labelId="user-form-title"
      title={userForm.isEdit ? "Edit user" : "Add new user"}
      sub={userForm.isEdit ? `Editing ${nameOf(user)}` : "Create a new platform user"}
      onClose={onClose}
      footer={footer}
    >
      <FormError message={userForm.error} />
      <UserFields
        form={userForm.form}
        set={userForm.set}
        isEdit={userForm.isEdit}
        roles={roles}
        companies={companies}
        needsCompany={needsCompany}
        personId={user?.Id ?? null}
        fieldErrors={userForm.fieldErrors}
      />
    </Modal>
  );
}
