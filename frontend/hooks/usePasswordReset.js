import { useEffect, useState } from "react";
import { api, getErrorMessage } from "@/lib/apiClient";
import useCompanyCode from "@/hooks/useCompanyCode";

export const RESEND_SECONDS = 60;
export const MIN_PASSWORD_LENGTH = 8;
const CODE_PATTERN = /^\d{6}$/;
const NO_FIELDS_BAD = Object.freeze({ code: false, password: false, confirm: false });

export const MESSAGES = Object.freeze({
  companyCode: "Enter your company code.",
  login: "Enter your username or email.",
  code: "Enter the 6-digit code from the email.",
  password: `Use at least ${MIN_PASSWORD_LENGTH} characters for the new password.`,
  confirm: "The two passwords do not match.",
});

// Seconds left before "Resend code" works again; counts down once a second.
function useCountdown() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (seconds <= 0) return undefined;
    const timer = setTimeout(() => setSeconds((left) => left - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  return [seconds, setSeconds];
}

// { field: message } for each empty box of step 1, in screen order.
function missingOf(account) {
  const missing = ["companyCode", "login"].filter((key) => !account[key]);
  return Object.fromEntries(missing.map((key) => [key, MESSAGES[key]]));
}

// The step 1 boxes: company code (pre-filled from this device) and username or email.
// check(e) returns the trimmed { companyCode, login }, or null after flagging the empty boxes.
function useAccountFields() {
  const company = useCompanyCode();
  const [login, setLogin] = useState("");
  const [errors, setErrors] = useState({});
  // Typing in a box takes its message away.
  const edit = (key, setValue) => (value) => {
    setValue(value);
    setErrors((current) => ({ ...current, [key]: "" }));
  };

  function check(e) {
    const account = { companyCode: company.code.trim(), login: login.trim() };
    const missing = missingOf(account);
    const firstMissing = Object.keys(missing)[0];
    // Clear first so a second failed try shakes the field again.
    setErrors({});
    if (!firstMissing) return account;
    e.currentTarget.elements.namedItem(firstMissing)?.focus();
    requestAnimationFrame(() => setErrors(missing));
    return null;
  }

  return {
    companyCode: company.code,
    setCompanyCode: edit("companyCode", company.setCode),
    forgetCode: company.canForget ? company.forget : null,
    login,
    setLogin: edit("login", setLogin),
    errors,
    check,
  };
}

// Step 1 (ask for a code) and "Resend code" on step 2. A person is found by company code plus
// username or email. `sentTo` is that { companyCode, login } once a code was asked for; null
// while the user is still on step 1.
export function useCodeRequest() {
  const fields = useAccountFields();
  const [sentTo, setSentTo] = useState(null);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [cooldown, setCooldown] = useCountdown();

  async function request(account) {
    setError("");
    setStatus("loading");
    try {
      const res = await api.post("/auth/forgot-password", account);
      setSentTo(account);
      setNotice(res.data.message);
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setError(getErrorMessage(err, "Could not send the code. Please try again."));
    }
    setStatus("idle");
  }

  function submit(e) {
    e.preventDefault();
    setError("");
    const account = fields.check(e);
    if (account) request(account);
  }

  function resend() {
    if (cooldown === 0 && status === "idle") request(sentTo);
  }

  function changeAccount() {
    setSentTo(null);
    setNotice("");
    setError("");
  }

  return {
    ...fields, sentTo, status, error, notice, cooldown, submit, resend, changeAccount,
  };
}

function findProblem({ code, password, confirm }) {
  if (!CODE_PATTERN.test(code)) return ["code", MESSAGES.code];
  if (password.length < MIN_PASSWORD_LENGTH) return ["password", MESSAGES.password];
  if (password !== confirm) return ["confirm", MESSAGES.confirm];
  return null;
}

// Step 2: the emailed code plus the new password, typed twice. account: { companyCode, login }.
export function useNewPassword(account) {
  const [fields, setFields] = useState({ code: "", password: "", confirm: "" });
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [bad, setBad] = useState(NO_FIELDS_BAD);

  const setField = (name) => (value) => setFields((current) => ({ ...current, [name]: value }));

  async function submit(e) {
    e.preventDefault();
    const problem = findProblem(fields);
    setBad(NO_FIELDS_BAD);
    if (problem) {
      setError(problem[1]);
      requestAnimationFrame(() => setBad({ ...NO_FIELDS_BAD, [problem[0]]: true }));
      return;
    }
    setError("");
    setStatus("loading");
    try {
      await api.post("/auth/reset-password", {
        ...account, code: fields.code, newPassword: fields.password,
      });
      setStatus("done");
    } catch (err) {
      setStatus("idle");
      setError(getErrorMessage(err, "Could not change the password. Please try again."));
    }
  }

  return {
    fields, setField, status, error, bad, submit,
  };
}
