"use client";

import Link from "next/link";
import { Alert, PasswordField, SubmitButton } from "@/components/AuthFormParts";
import AuthShell from "@/components/marketing/AuthShell";
import { Mail } from "@/components/marketing/icons";
import useAcceptInvite, { INVALID_LINK } from "@/hooks/useAcceptInvite";

function initials(name) {
  return (name || "?").split(/\s+/).map((part) => part[0]).join("").slice(0, 2)
    .toUpperCase();
}

function InvitedBy({ invite }) {
  const team = invite.managerName ? ` · Team: ${invite.managerName}` : "";
  return (
    <div className="invited-by rise" style={{ "--i": 3 }}>
      <span className="av" aria-hidden="true">{initials(invite.inviterName)}</span>
      <div>
        <b>{invite.inviterName || "Your admin"}</b>
        {" invited you"}
        <small>{`Role: ${invite.roleName}${team}`}</small>
      </div>
    </div>
  );
}

function AcceptForm({ view }) {
  const {
    invite, fields, setField, submit,
  } = view;
  return (
    <form onSubmit={view.accept} noValidate>
      <Alert message={submit.error} />
      <InvitedBy invite={invite} />
      <div className="ro-email rise" style={{ "--i": 3 }}>
        <Mail className="ic" />
        <span>{invite.email}</span>
      </div>
      <PasswordField
        label="New password"
        value={fields.password}
        onChange={setField("password")}
        autoComplete="new-password"
        placeholder="At least 8 characters"
      />
      <PasswordField
        label="Confirm new password"
        value={fields.confirm}
        onChange={setField("confirm")}
        rise={5}
        autoComplete="new-password"
        placeholder="Type it again"
      />
      <div className="rise" style={{ "--i": 6 }}>
        <SubmitButton status={submit.status} label="Create my account" doneLabel="Welcome!" />
      </div>
    </form>
  );
}

function InvalidLink() {
  return (
    <>
      <Alert message={INVALID_LINK} />
      <Link className="btn" href="/login">
        <span className="txt">Go to sign in</span>
      </Link>
    </>
  );
}

const SIGN_IN_HELP = (
  <>
    Already set your password?
    {" "}
    <Link className="link" href="/login">Sign in</Link>
  </>
);

const TITLES = {
  loading: ["Invite", "Opening your invite…", "One moment."],
  invalid: ["Invite", "This invite link no longer works",
    "It may have expired (links last 7 days), been used already, or been cancelled."],
};

// The page behind the "Accept invite" email button.
export default function AcceptInvite() {
  const view = useAcceptInvite();
  const [badge, title, sub] = view.status === "ready"
    ? ["You're invited", `Join ${view.invite.companyName}`,
      "Set a password to finish creating your account."]
    : TITLES[view.status];
  return (
    <AuthShell badge={badge} title={title} sub={sub} help={SIGN_IN_HELP}>
      {view.status === "ready" && <AcceptForm view={view} />}
      {view.status === "invalid" && <InvalidLink />}
    </AuthShell>
  );
}
