"use client";

import { useId, useState } from "react";
import {
  ArrowRight, Building, Lock, User,
} from "@/components/marketing/icons";

// Form pieces shared by the sign-in and the reset-password pages (styles in login.css).

const EYE_OPEN = (
  <>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="3" />
  </>
);
const EYE_SHUT = (
  <>
    <path d={"M3 3l18 18M10.6 6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.8"
      + "M6.6 6.9C4 8.6 2.5 12 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.2-1"}
    />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </>
);

// tone "error" (default) is announced at once; "ok" is a polite status message.
export function Alert({ message, tone = "error" }) {
  if (!message) return null;
  const isError = tone === "error";
  return (
    <div className={`alert${isError ? "" : " ok"}`} role={isError ? "alert" : "status"}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        {isError
          ? <path d="M12 7.5v5.5M12 16.5v.01" strokeLinecap="round" />
          : <path d="m8 12.5 3 3 5-6" strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
      <span>{message}</span>
    </div>
  );
}

// A labelled box in the sign-in style. `error` shows under the box and turns it red; else
// `hint` shows there. `bad` only turns it red (for a message shown elsewhere on the form).
function TextBox({
  label, icon, aside = null, rise, bad, error, hint, value, onChange, inputProps, children = null,
}) {
  const id = useId();
  const note = error || hint;
  const noteId = `${id}-note`;
  return (
    <div className={`field rise${bad || error ? " bad" : ""}`} style={{ "--i": rise }}>
      <div className="label-row">
        <label className="lbl" htmlFor={id}>{label}</label>
        {aside}
      </div>
      <div className="input">
        {icon}
        <input
          id={id}
          value={value}
          aria-invalid={bad || error ? true : undefined}
          aria-describedby={note ? noteId : undefined}
          onChange={(e) => onChange(e.target.value)}
          {...inputProps}
        />
        {children}
      </div>
      {error && <p className="field-msg" id={noteId} role="alert">{error}</p>}
      {!error && hint && <p className="field-hint" id={noteId}>{hint}</p>}
    </div>
  );
}

// `onForget` (shown as "Not your company?") clears a code remembered on this device; the
// empty box then gets the focus.
export function CompanyCodeField({
  value, onChange, error, rise = 3, onForget = null,
}) {
  function forget(e) {
    const box = e.currentTarget.form?.elements.namedItem("companyCode");
    onForget();
    box?.focus();
  }
  const aside = onForget && (
    <button className="link" type="button" onClick={forget}>Not your company?</button>
  );
  return (
    <TextBox
      label="Company code"
      icon={<Building className="ic" />}
      aside={aside}
      rise={rise}
      error={error}
      hint="Your admin gives you this code."
      value={value}
      onChange={onChange}
      inputProps={{
        name: "companyCode",
        type: "text",
        autoComplete: "organization",
        autoCapitalize: "characters",
        spellCheck: false,
        placeholder: "e.g. ACME",
      }}
    />
  );
}

// One box for either: people may have a username, an email, or both.
export function LoginField({
  value, onChange, error, rise = 4,
}) {
  return (
    <TextBox
      label="Username or email"
      icon={<User className="ic" />}
      rise={rise}
      error={error}
      value={value}
      onChange={onChange}
      inputProps={{
        name: "login",
        type: "text",
        autoComplete: "username",
        autoCapitalize: "none",
        spellCheck: false,
        placeholder: "Username or name@company.com",
      }}
    />
  );
}

function EyeButton({ show, onToggle }) {
  return (
    <button
      className="eye"
      type="button"
      aria-label={show ? "Hide password" : "Show password"}
      onClick={onToggle}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {show ? EYE_SHUT : EYE_OPEN}
      </svg>
    </button>
  );
}

// `aside` sits at the right of the label, e.g. the "Forgot password?" link.
export function PasswordField({
  label = "Password",
  value,
  onChange,
  bad,
  error,
  rise = 4,
  name,
  autoComplete = "current-password",
  placeholder = "Enter your password",
  aside = null,
}) {
  const [show, setShow] = useState(false);
  return (
    <TextBox
      label={label}
      icon={<Lock className="ic" width={1.8} />}
      aside={aside}
      rise={rise}
      bad={bad}
      error={error}
      value={value}
      onChange={onChange}
      inputProps={{
        name, type: show ? "text" : "password", autoComplete, placeholder,
      }}
    >
      <EyeButton show={show} onToggle={() => setShow((v) => !v)} />
    </TextBox>
  );
}

// status: "idle" | "loading" | "done".
export function SubmitButton({ status, label, doneLabel }) {
  const className = ["btn", status === "loading" && "loading", status === "done" && "done"]
    .filter(Boolean).join(" ");
  return (
    <button
      className={className}
      type="submit"
      disabled={status !== "idle"}
      aria-busy={status === "loading"}
    >
      <svg className="ok" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6">
        <path d="m5 12.5 4.5 4.5L19 7.5" pathLength="30" strokeLinecap="round" />
      </svg>
      <span className="txt">{status === "done" ? doneLabel : label}</span>
      <ArrowRight />
      <span className="spin" aria-hidden="true" />
    </button>
  );
}
