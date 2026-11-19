"use client";

import { useId, useState } from "react";
import { ArrowRight, Lock, Mail } from "@/components/marketing/icons";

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

export function EmailField({
  value, onChange, bad, rise = 3,
}) {
  const id = useId();
  return (
    <div className={`field rise${bad ? " bad" : ""}`} style={{ "--i": rise }}>
      <label className="lbl" htmlFor={id}>Work email</label>
      <div className="input">
        <Mail className="ic" />
        <input
          id={id}
          type="email"
          autoComplete="username"
          placeholder="name@company.com"
          value={value}
          aria-invalid={bad || undefined}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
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
  rise = 4,
  autoComplete = "current-password",
  placeholder = "Enter your password",
  aside = null,
}) {
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <div className={`field rise${bad ? " bad" : ""}`} style={{ "--i": rise }}>
      <div className="label-row">
        <label className="lbl" htmlFor={id}>{label}</label>
        {aside}
      </div>
      <div className="input">
        <Lock className="ic" width={1.8} />
        <input
          id={id}
          type={show ? "text" : "password"}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          aria-invalid={bad || undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        <EyeButton show={show} onToggle={() => setShow((v) => !v)} />
      </div>
    </div>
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
