"use client";

import { useState } from "react";
import { api, getErrorMessage } from "@/lib/apiClient";
import Modal, { ModalFooter } from "@/components/Modal";
import FormError from "@/components/FormError";
import { SelectField, TextField } from "@/components/FormFields";
import usePlanOptions from "@/hooks/usePlanOptions";
import {
  EMPTY_FORM, INDUSTRY_OPTIONS, PLAN_OPTIONS, formProblem, toBody, toForm,
} from "./companyForm";

const STATUS_OPTIONS = [{ value: 1, label: "Active" }, { value: 0, label: "Inactive" }];

function useCompanyForm({ company, onSaved, showToast }) {
  const [form, setForm] = useState(() => (company ? toForm(company) : EMPTY_FORM));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isEdit = Boolean(company);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  async function save() {
    const problem = formProblem(form, isEdit);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      const body = toBody(form, isEdit);
      const res = isEdit
        ? await api.put(`/companies/${company.Id}`, body)
        : await api.post("/companies", body);
      if (!res.data?.success) {
        setError(res.data?.message || "Failed to save.");
        return;
      }
      // A new company: the server says how the industry setup and the admin invite went.
      const created = res.data.message || "Company created successfully!";
      onSaved(isEdit ? "Company updated successfully!" : created);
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

function IndustryField({ form, set }) {
  return (
    <SelectField
      id="company-industry"
      label="Industry"
      options={INDUSTRY_OPTIONS}
      value={form.industry}
      onChange={set("industry")}
      hint="Sets up client types, designations, fields and words for this industry."
    />
  );
}

// Every company has a company admin. They are added with the company and emailed an invite
// to set their own password.
function AdminFields({ form, set }) {
  const text = (key, id, label, extra = {}) => (
    <TextField id={id} label={label} value={form[key]} onChange={set(key)} {...extra} />
  );
  return (
    <section className="wk-detail-section" aria-labelledby="company-admin-heading">
      <h3 className="wk-form-heading" id="company-admin-heading">Company admin</h3>
      <div className="wk-form-row">
        {text("adminFirstName", "company-admin-first", "First name", { required: true })}
        {text("adminLastName", "company-admin-last", "Last name")}
      </div>
      <div className="wk-form-row">
        {text("adminEmail", "company-admin-email", "Email", {
          type: "email",
          required: true,
          placeholder: "admin@company.com",
          hint: "We email them a link to set their password. It works for 7 days.",
        })}
        {text("adminPhone", "company-admin-phone", "Phone", {
          type: "tel", placeholder: "+91 98765 43210",
        })}
      </div>
    </section>
  );
}

// The plans WorKiya offers (the built-in three until they load), keeping the company's own
// plan in the list even when it is no longer offered.
function usePlanChoices(current) {
  const plans = usePlanOptions();
  const options = plans.length > 0
    ? plans.map((p) => ({ value: p.code, label: p.name })) : PLAN_OPTIONS;
  return options.some((o) => o.value === current) || !current
    ? options : [...options, { value: current, label: current }];
}

// planHint: the plan was changed while editing, which moves the company's modules.
function PlanAndStatus({ form, set, planHint }) {
  const planOptions = usePlanChoices(form.plan);
  return (
    <div className="wk-form-row">
      <SelectField
        id="company-plan"
        label="Plan"
        options={planOptions}
        value={form.plan}
        onChange={set("plan")}
        hint={planHint ? "Saving moves the company's modules to this plan." : undefined}
      />
      <SelectField
        id="company-status"
        label="Status"
        options={STATUS_OPTIONS}
        value={form.isActive}
        onChange={(v) => set("isActive")(Number(v))}
      />
    </div>
  );
}

// isEdit: the industry is chosen only when creating (later: Settings → Industry & features).
// savedPlan: the company's plan before this edit; a new one moves its modules.
function CompanyFields({
  form, set, isEdit, savedPlan,
}) {
  const text = (key, id, label, extra = {}) => (
    <TextField id={id} label={label} value={form[key]} onChange={set(key)} {...extra} />
  );
  return (
    <>
      <div className="wk-form-row">
        {text("name", "company-name", "Company name", { required: true, placeholder: "Acme Corp" })}
        {text("key", "company-key", "Company code", {
          placeholder: "acme-corp",
          hint: "People type it to sign in. Made from the name when left blank.",
        })}
      </div>
      <div className="wk-form-row">
        {text("contactEmail", "company-email", "Contact email", {
          type: "email", placeholder: "contact@company.com",
        })}
        {text("contactPhone", "company-phone", "Contact phone", {
          type: "tel", placeholder: "+91 98765 43210",
        })}
      </div>
      {text("address", "company-address", "Address", { placeholder: "123 Main Street" })}
      <div className="wk-form-row">
        {text("city", "company-city", "City", { placeholder: "Mumbai" })}
        {text("country", "company-country", "Country", { placeholder: "India" })}
      </div>
      <PlanAndStatus form={form} set={set} planHint={isEdit && savedPlan !== form.plan} />
      {!isEdit && <IndustryField form={form} set={set} />}
      {!isEdit && <AdminFields form={form} set={set} />}
    </>
  );
}

// Add (company = null) or edit a company. Saving reloads the list through onSaved(message).
export default function CompanyFormModal({
  company, onClose, onSaved, showToast,
}) {
  const companyForm = useCompanyForm({ company, onSaved, showToast });
  const footer = (
    <ModalFooter
      onCancel={onClose}
      onSubmit={companyForm.save}
      busy={companyForm.saving}
      label={companyForm.isEdit ? "Update company" : "Add company"}
    />
  );
  return (
    <Modal
      icon={companyForm.isEdit ? "edit" : "corporate_fare"}
      labelId="company-form-title"
      title={companyForm.isEdit ? "Edit company" : "Add new company"}
      sub={companyForm.isEdit ? `Editing ${company.Name}` : "Register a new organization"}
      onClose={onClose}
      footer={footer}
    >
      <FormError message={companyForm.error} />
      <CompanyFields
        form={companyForm.form}
        set={companyForm.set}
        isEdit={companyForm.isEdit}
        savedPlan={company?.Plan}
      />
    </Modal>
  );
}
