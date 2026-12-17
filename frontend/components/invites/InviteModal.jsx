"use client";

import { useState } from "react";
import { api, getErrorMessage } from "@/lib/apiClient";
import Modal, { ModalFooter } from "@/components/Modal";
import FormError from "@/components/FormError";
import { TextField } from "@/components/FormFields";
import ReportsToField from "@/components/people/ReportsToField";
import PersonCompanyField from "@/components/people/PersonCompanyField";
import { useTakenErrors } from "@/components/people/takenErrors";
import Icon from "@/components/Icon";

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;
export const INVITE_DAYS = 7;
const EMPTY = {
  firstName: "", lastName: "", email: "", phoneNumber: "", managerId: "", companyId: "",
};

// Fields the API can refuse as already used in the company.
const UNIQUE_FIELD_IDS = { email: "invite-email" };

const TITLES = {
  EMPLOYEE: "Invite employee",
  MANAGER: "Invite manager",
};

export function invitationProblem(form, needsCompany) {
  if (!form.firstName.trim()) return "First name is required.";
  if (!EMAIL_PATTERN.test(form.email.trim())) return "Enter a valid work email.";
  if (needsCompany && !form.companyId) return "Choose a company.";
  return "";
}

export function personName(user) {
  return [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.displayName || "";
}

function useInviteForm({
  inviteRole, user, onSent, showToast,
}) {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const taken = useTakenErrors(UNIQUE_FIELD_IDS);
  // A new company means a new "Reports to".
  const set = (key) => (value) => {
    setForm((f) => ({
      ...f, [key]: value, ...(key === "companyId" ? { managerId: "" } : {}),
    }));
    taken.clearField(key);
  };
  const needsCompany = user?.roleCode === "SUPER_ADMIN";

  async function send() {
    const problem = invitationProblem(form, needsCompany);
    setError(problem);
    taken.clearAll();
    if (problem) return;
    setBusy(true);
    try {
      const res = await api.post("/invites", {
        ...form,
        email: form.email.trim(),
        role: inviteRole,
        companyId: needsCompany ? form.companyId : "",
      });
      onSent(res.data.message, res.data.data?.emailSent !== false);
    } catch (err) {
      if (taken.showTaken(err)) return;
      const message = getErrorMessage(err, "Could not send the invite.");
      setError(message);
      if (!err.response) showToast(message, "error");
    } finally {
      setBusy(false);
    }
  }

  return {
    form, set, send, busy, error, needsCompany, fieldErrors: taken.fieldErrors,
  };
}

// Who the invited person reports to: a manager inviting puts them in their own team (fixed);
// an admin picks from the company (a manager for an employee, an admin or higher manager for
// a manager).
function TeamField({ invite, inviteRole, user }) {
  const { form, set, needsCompany } = invite;
  if (user?.roleCode === "MANAGER") {
    return (
      <div className="wk-field">
        <span className="wk-label">Team</span>
        <div className="wk-input-wrap">
          <Icon name="lock" />
          <input
            className="wk-input"
            aria-label="Team"
            readOnly
            value={`Your team · ${personName(user)}`}
          />
        </div>
      </div>
    );
  }
  return (
    <ReportsToField
      id="invite-manager"
      forRole={inviteRole}
      companyId={needsCompany ? form.companyId : null}
      value={form.managerId}
      onChange={set("managerId")}
      enabled={!needsCompany || Boolean(form.companyId)}
    />
  );
}

// The company comes first: a SUPER_ADMIN picks it, an admin sees their own (locked). A
// manager invites into their own team, so no company field.
function CompanyField({ invite, user, companies }) {
  if (user?.roleCode === "MANAGER") return null;
  return (
    <PersonCompanyField
      id="invite-company"
      companies={companies}
      value={invite.form.companyId}
      onChange={invite.set("companyId")}
    />
  );
}

function InviteFields({
  invite, inviteRole, user, companies,
}) {
  const { form, set } = invite;
  return (
    <>
      <CompanyField invite={invite} user={user} companies={companies} />
      <div className="wk-form-row">
        <TextField
          id="invite-first"
          label="First name"
          required
          value={form.firstName}
          onChange={set("firstName")}
        />
        <TextField
          id="invite-last"
          label="Last name"
          value={form.lastName}
          onChange={set("lastName")}
        />
      </div>
      <TextField
        id="invite-email"
        label="Work email"
        type="email"
        required
        placeholder="name@company.com"
        hint="The invite goes to this address. They sign in with it and your company code."
        error={invite.fieldErrors.email}
        value={form.email}
        onChange={set("email")}
      />
      <div className="wk-form-row">
        <TextField
          id="invite-phone"
          label="Phone"
          type="tel"
          placeholder="+91 98765 43210"
          value={form.phoneNumber}
          onChange={set("phoneNumber")}
        />
        <TeamField invite={invite} inviteRole={inviteRole} user={user} />
      </div>
    </>
  );
}

// "Invite employee" / "Invite manager": emails a link; the person sets their own password.
export default function InviteModal({
  inviteRole, user, companies = [], onClose, onSent, showToast,
}) {
  const invite = useInviteForm({
    inviteRole, user, onSent, showToast,
  });
  const isManager = user?.roleCode === "MANAGER";
  const footer = (
    <ModalFooter
      onCancel={onClose}
      onSubmit={invite.send}
      busy={invite.busy}
      icon="send"
      label="Send invite"
      busyLabel="Sending…"
    />
  );
  return (
    <Modal
      icon="forward_to_inbox"
      labelId="invite-title"
      title={isManager ? "Invite to your team" : TITLES[inviteRole]}
      sub="They'll get an email to set their own password"
      onClose={onClose}
      footer={footer}
    >
      <FormError message={invite.error} />
      <InviteFields
        invite={invite}
        inviteRole={inviteRole}
        user={user}
        companies={companies}
      />
      <div className="wk-banner wk-banner--info">
        <Icon name="info" />
        <span>
          {`The link works for ${INVITE_DAYS} days and only once. `}
          {isManager
            ? "Your admin can move people between teams later."
            : "You can resend or cancel it from the list."}
        </span>
      </div>
    </Modal>
  );
}
