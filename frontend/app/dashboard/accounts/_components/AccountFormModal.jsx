"use client";

import { useState } from "react";
import { api, getErrorMessage } from "@/lib/apiClient";
import { NEEDS_APPROVAL } from "@/lib/clientChanges";
import CustomFieldInputs from "@/components/CustomFieldInputs";
import { useCustomFields } from "@/hooks/useCustomFields";
import { useCompanyScope } from "@/hooks/companyScope";
import Modal, { ModalFooter } from "@/components/Modal";
import ErrorText from "@/components/FormError";
import AccountFormFields from "./AccountFormFields";
import ClientClassFields from "./ClientClassFields";
import {
  BLANK_FORM, fieldsForType, toBody, toForm,
} from "./accountForm";

const ID_PREFIX = "account-form";

function CompanySelect({ companies, value, onChange }) {
  return (
    <div className="wk-field">
      <label htmlFor={`${ID_PREFIX}-company`} className="wk-label">
        Company<span className="wk-req" aria-hidden="true">*</span>
      </label>
      <select
        id={`${ID_PREFIX}-company`}
        className="wk-select"
        value={value}
        onChange={(e) => onChange("companyId", e.target.value)}
      >
        <option value="">Select Company</option>
        {companies.map((c) => <option key={c.Id} value={c.Id}>{c.Name}</option>)}
      </select>
    </div>
  );
}

// scopeId: the company a SUPER_ADMIN is working in; a new client goes there.
// onNeedsApproval(form): the Manager may not change clients directly (409); null: show the error.
function useAccountForm({
  account, isSuperAdmin, onSaved, defaultTypeId, scopeId, onNeedsApproval,
}) {
  const [form, setForm] = useState(account ? toForm(account) : {
    ...BLANK_FORM,
    clientTypeId: defaultTypeId ? String(defaultTypeId) : "",
    companyId: scopeId ? String(scopeId) : "",
  });
  // A SUPER_ADMIN sees the custom fields of the account's (or the chosen) company.
  const { fields } = useCustomFields("ACCOUNT", form.companyId || null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  async function save() {
    if (!form.name.trim()) return setError("Name is required.");
    if (!account && isSuperAdmin && !form.companyId) return setError("Select a company.");
    setSaving(true);
    setError("");
    try {
      const body = toBody(form, { includeCompany: !account && isSuperAdmin, fields });
      if (account) await api.put(`/accounts/${account.id}`, body);
      else await api.post("/accounts", body);
      return onSaved(Boolean(account));
    } catch (err) {
      if (onNeedsApproval && err?.response?.data?.errorCode === NEEDS_APPROVAL) {
        return setError({ needsApproval: true, message: getErrorMessage(err, "") });
      }
      return setError(getErrorMessage(err, "Save failed."));
    } finally {
      setSaving(false);
    }
  }

  return {
    form, fields, setField, save, saving, error,
  };
}

// Add/edit modal. account = null for a new record.
// The 409 offer: send the same details as a request instead.
function ApprovalOffer({ message, onSend }) {
  return (
    <div className="wk-cc-note" role="alert">
      <span>{message || "Your client changes need approval."}</span>
      <button type="button" className="wk-btn wk-btn--primary wk-btn--sm" onClick={onSend}>
        Send as a request
      </button>
    </div>
  );
}

export default function AccountFormModal({
  account, singular, companies, isSuperAdmin, onClose, onSaved, defaultTypeId, onNeedsApproval,
}) {
  const scopeId = useCompanyScope();
  const {
    form, fields, setField, save, saving, error,
  } = useAccountForm({
    account, isSuperAdmin, onSaved, defaultTypeId, scopeId, onNeedsApproval,
  });
  const footer = (
    <ModalFooter onCancel={onClose} onSubmit={save} busy={saving} label={`Save ${singular}`} />
  );
  return (
    <Modal
      icon="medical_services"
      labelId="account-form-title"
      title={account ? `Edit ${singular}` : `Add New ${singular}`}
      sub={`${singular} details are used for visits and assignments`}
      onClose={onClose}
      footer={footer}
      size="lg"
    >
      <ClientClassFields form={form} onChange={setField} />
      <AccountFormFields form={form} onChange={setField} singular={singular} idPrefix={ID_PREFIX} />
      {isSuperAdmin && !account && !scopeId && (
        <CompanySelect companies={companies} value={form.companyId} onChange={setField} />
      )}
      <CustomFieldInputs
        fields={fieldsForType(fields || [], form.clientTypeId)}
        values={form.extraFields}
        onChange={(next) => setField("extraFields", next)}
        idPrefix={`${ID_PREFIX}-extra`}
      />
      {error?.needsApproval
        ? <ApprovalOffer message={error.message} onSend={() => onNeedsApproval(form)} />
        : <ErrorText message={error} />}
    </Modal>
  );
}
