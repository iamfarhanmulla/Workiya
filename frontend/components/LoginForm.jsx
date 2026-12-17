"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import {
  Alert, CompanyCodeField, LoginField, PasswordField, SubmitButton,
} from "@/components/AuthFormParts";
import useCompanyCode from "@/hooks/useCompanyCode";
import { rememberCompanyCode } from "@/lib/companyCode";
import { setUser } from "@/store/authSlice";
import { api, getErrorMessage } from "@/lib/apiClient";

export const MESSAGES = Object.freeze({
  companyCode: "Enter your company code.",
  login: "Enter your username or email.",
  password: "Enter your password.",
});
// Field order on screen: the first empty one gets the focus.
const FIELDS = ["companyCode", "login", "password"];

function RememberMe({ checked, onChange }) {
  return (
    <div className="remember rise" style={{ "--i": 6 }}>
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

// { field: message } for every empty field (a code or login of only spaces counts as empty).
export function findMissing({ companyCode, login, password }) {
  const values = { companyCode: companyCode.trim(), login: login.trim(), password };
  const missing = FIELDS.filter((key) => !values[key]);
  return Object.fromEntries(missing.map((key) => [key, MESSAGES[key]]));
}

// The company code is remembered on this device after a sign-in that worked, so field reps
// type it once. Not the platform code of a Super Admin: it must never show up pre-filled.
function remember(user, companyCode) {
  if (user.roleCode !== "SUPER_ADMIN") rememberCompanyCode(companyCode);
}

// Checks the fields, then signs in and opens the dashboard.
function useLoginSubmit(fields) {
  const router = useRouter();
  const dispatch = useDispatch();
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [errors, setErrors] = useState({});

  async function submit(e) {
    e.preventDefault();
    const missing = findMissing(fields);
    const firstMissing = FIELDS.find((key) => missing[key]);
    setError("");
    // Clear first so a second failed try shakes the fields again.
    setErrors({});
    if (firstMissing) {
      e.currentTarget.elements.namedItem(firstMissing)?.focus();
      requestAnimationFrame(() => setErrors(missing));
      return;
    }
    setStatus("loading");
    try {
      const companyCode = fields.companyCode.trim();
      const res = await api.post("/auth/login", {
        companyCode,
        login: fields.login.trim(),
        password: fields.password,
        rememberMe: fields.rememberMe,
      });
      const { user } = res.data.data;
      remember(user, companyCode);
      dispatch(setUser(user));
      setStatus("done");
      // A password an admin set must be replaced before anything else.
      router.push(user.mustChangePassword ? "/change-password" : "/dashboard");
    } catch (err) {
      setStatus("idle");
      setError(getErrorMessage(err, "Login failed. Please try again."));
    }
  }

  const clearError = (key) => setErrors((current) => ({ ...current, [key]: "" }));
  return {
    status, error, errors, submit, clearError,
  };
}

const FORGOT_LINK = <Link className="link" href="/forgot-password">Forgot password?</Link>;

export default function LoginForm() {
  const company = useCompanyCode();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const form = useLoginSubmit({
    companyCode: company.code, login, password, rememberMe,
  });
  const { errors } = form;
  // Typing in a field takes its message away.
  const edit = (key, setValue) => (value) => {
    setValue(value);
    form.clearError(key);
  };

  return (
    <form onSubmit={form.submit} noValidate>
      <Alert message={form.error} />
      <CompanyCodeField
        value={company.code}
        onChange={edit("companyCode", company.setCode)}
        error={errors.companyCode}
        onForget={company.canForget ? company.forget : null}
      />
      <LoginField value={login} onChange={edit("login", setLogin)} error={errors.login} />
      <PasswordField
        name="password"
        value={password}
        onChange={edit("password", setPassword)}
        error={errors.password}
        rise={5}
        aside={FORGOT_LINK}
      />
      <RememberMe checked={rememberMe} onChange={setRememberMe} />
      <div className="rise" style={{ "--i": 7 }}>
        <SubmitButton status={form.status} label="Sign in" doneLabel="Signed in" />
      </div>
    </form>
  );
}
