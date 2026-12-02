import { useEffect, useState } from "react";
import { api, getErrorMessage } from "@/lib/apiClient";

export const RESEND_SECONDS = 60;
export const MIN_PASSWORD_LENGTH = 8;
const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;
const CODE_PATTERN = /^\d{6}$/;
const NO_FIELDS_BAD = Object.freeze({ code: false, password: false, confirm: false });

export const MESSAGES = Object.freeze({
  email: "Enter your work email.",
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

// Step 1 (ask for a code) and "Resend code" on step 2. `sentTo` is the address the code went
// to; empty while the user is still on step 1.
export function useCodeRequest() {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [badEmail, setBadEmail] = useState(false);
  const [cooldown, setCooldown] = useCountdown();

  async function request(address) {
    setError("");
    setStatus("loading");
    try {
      const res = await api.post("/auth/forgot-password", { email: address });
      setSentTo(address);
      setNotice(res.data.message);
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setError(getErrorMessage(err, "Could not send the code. Please try again."));
    }
    setStatus("idle");
  }

  function submit(e) {
    e.preventDefault();
    const address = email.trim();
    // Clear first so a second failed try shakes the field again.
    setBadEmail(false);
    if (!EMAIL_PATTERN.test(address)) {
      setError(MESSAGES.email);
      requestAnimationFrame(() => setBadEmail(true));
      return;
    }
    request(address);
  }

  function resend() {
    if (cooldown === 0 && status === "idle") request(sentTo);
  }

  function changeEmail() {
    setSentTo("");
    setNotice("");
    setError("");
  }

  return {
    email, setEmail, sentTo, status, error, notice, badEmail, cooldown, submit, resend, changeEmail,
  };
}

function findProblem({ code, password, confirm }) {
  if (!CODE_PATTERN.test(code)) return ["code", MESSAGES.code];
  if (password.length < MIN_PASSWORD_LENGTH) return ["password", MESSAGES.password];
  if (password !== confirm) return ["confirm", MESSAGES.confirm];
  return null;
}

// Step 2: the emailed code plus the new password, typed twice.
export function useNewPassword(email) {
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
        email, code: fields.code, newPassword: fields.password,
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
