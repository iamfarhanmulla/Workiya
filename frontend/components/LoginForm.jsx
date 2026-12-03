"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import {
  Alert, EmailField, PasswordField, SubmitButton,
} from "@/components/AuthFormParts";
import { setUser } from "@/store/authSlice";
import { api, getErrorMessage } from "@/lib/apiClient";

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;
export const MISSING_MESSAGE = "Enter your work email and password.";
const NO_FIELDS_BAD = { email: false, password: false };

function RememberMe({ checked, onChange }) {
  return (
    <div className="remember rise" style={{ "--i": 5 }}>
      <label className="check">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="box">
          <svg viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2.4">
            <path d="m2.5 7.5 3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        Keep me signed in
      </label>
    </div>
  );
}

// Which fields to flag before calling the API: empty ones, and an email that isn't one.
function findMissing(email, password) {
  return {
    email: !EMAIL_PATTERN.test(email.trim()),
    password: !password,
  };
}

// Checks the fields, then signs in and opens the dashboard.
function useLoginSubmit({ email, password, rememberMe }) {
  const router = useRouter();
  const dispatch = useDispatch();
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [bad, setBad] = useState(NO_FIELDS_BAD);

  async function submit(e) {
    e.preventDefault();
    const missing = findMissing(email, password);
    // Clear first so a second failed try shakes the fields again.
    setBad(NO_FIELDS_BAD);
    if (missing.email || missing.password) {
      setError(MISSING_MESSAGE);
      requestAnimationFrame(() => setBad(missing));
      return;
    }
    setError("");
    setStatus("loading");
    try {
      const res = await api.post("/auth/login", { email: email.trim(), password, rememberMe });
      const { user } = res.data.data;
      dispatch(setUser(user));
      setStatus("done");
      // A password an admin set must be replaced before anything else.
      router.push(user.mustChangePassword ? "/change-password" : "/dashboard");
    } catch (err) {
      setStatus("idle");
      setError(getErrorMessage(err, "Login failed. Please try again."));
    }
  }

  return {
    status, error, bad, submit,
  };
}

const FORGOT_LINK = <Link className="link" href="/forgot-password">Forgot password?</Link>;

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const {
    status, error, bad, submit,
  } = useLoginSubmit({ email, password, rememberMe });

  return (
    <form onSubmit={submit} noValidate>
      <Alert message={error} />
      <EmailField value={email} onChange={setEmail} bad={bad.email} />
      <PasswordField
        value={password}
        onChange={setPassword}
        bad={bad.password}
        aside={FORGOT_LINK}
      />
      <RememberMe checked={rememberMe} onChange={setRememberMe} />
      <div className="rise" style={{ "--i": 6 }}>
        <SubmitButton status={status} label="Sign in" doneLabel="Signed in" />
      </div>
    </form>
  );
}
