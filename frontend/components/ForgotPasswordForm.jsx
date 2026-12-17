"use client";

import { useId } from "react";
import Link from "next/link";
import {
  Alert, CompanyCodeField, LoginField, PasswordField, SubmitButton,
} from "@/components/AuthFormParts";
import { ArrowRight, Mail } from "@/components/marketing/icons";
import { useCodeRequest, useNewPassword } from "@/hooks/usePasswordReset";

// Digits only, at most six: also what a phone pastes from the email or an SMS-style autofill.
function CodeField({ value, onChange, bad }) {
  const id = useId();
  return (
    <div className={`field code-field rise${bad ? " bad" : ""}`} style={{ "--i": 3 }}>
      <label className="lbl" htmlFor={id}>6-digit code</label>
      <div className="input">
        <Mail className="ic" />
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          maxLength={6}
          value={value}
          aria-invalid={bad || undefined}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        />
      </div>
    </div>
  );
}

// Step 1: who the person is. The code goes to the email saved on their account.
function AccountStep({ request }) {
  const { errors } = request;
  return (
    <form onSubmit={request.submit} noValidate>
      <Alert message={request.error} />
      <CompanyCodeField
        value={request.companyCode}
        onChange={request.setCompanyCode}
        error={errors.companyCode}
        onForget={request.forgetCode}
      />
      <LoginField value={request.login} onChange={request.setLogin} error={errors.login} />
      <div className="rise" style={{ "--i": 6 }}>
        <SubmitButton status={request.status} label="Send code" doneLabel="Sent" />
      </div>
    </form>
  );
}

function StepLinks({ request }) {
  const waiting = request.cooldown > 0;
  return (
    <div className="step-links rise" style={{ "--i": 6 }}>
      <button
        className="link"
        type="button"
        onClick={request.resend}
        disabled={waiting || request.status !== "idle"}
      >
        {waiting ? `Resend code in ${request.cooldown}s` : "Resend code"}
      </button>
      <button className="link" type="button" onClick={request.changeAccount}>
        Use a different account
      </button>
    </div>
  );
}

function DoneStep() {
  return (
    <>
      <Alert tone="ok" message="Password changed. You were signed out on every device." />
      <Link className="btn" href="/login">
        <span className="txt">Sign in</span>
        <ArrowRight />
      </Link>
    </>
  );
}

function CodeStep({ request }) {
  const reset = useNewPassword(request.sentTo);
  if (reset.status === "done") return <DoneStep />;
  const { fields, setField, bad } = reset;
  return (
    <form onSubmit={reset.submit} noValidate>
      <Alert tone="ok" message={reset.error || request.error ? "" : request.notice} />
      <Alert message={reset.error || request.error} />
      <CodeField value={fields.code} onChange={setField("code")} bad={bad.code} />
      <PasswordField
        label="New password"
        value={fields.password}
        onChange={setField("password")}
        bad={bad.password}
        autoComplete="new-password"
        placeholder="At least 8 characters"
      />
      <PasswordField
        label="Confirm new password"
        value={fields.confirm}
        onChange={setField("confirm")}
        bad={bad.confirm}
        rise={5}
        autoComplete="new-password"
        placeholder="Type it again"
      />
      <StepLinks request={request} />
      <div className="rise" style={{ "--i": 6 }}>
        <SubmitButton status={reset.status} label="Reset password" doneLabel="Password changed" />
      </div>
    </form>
  );
}

// "Forgot password": ask for an emailed 6-digit code (company code + username or email), then
// set a new password with it.
export default function ForgotPasswordForm() {
  const request = useCodeRequest();
  return request.sentTo
    ? <CodeStep request={request} />
    : <AccountStep request={request} />;
}
