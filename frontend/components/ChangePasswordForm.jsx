"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import { Alert, PasswordField, SubmitButton } from "@/components/AuthFormParts";
import { api, getErrorMessage } from "@/lib/apiClient";
import { logoutUser, setUser } from "@/store/authSlice";
import { MESSAGES, MIN_PASSWORD_LENGTH } from "@/hooks/usePasswordReset";

const EMPTY = { current: "", password: "", confirm: "" };

export function changeProblem({ current, password, confirm }) {
  if (!current) return "Enter the temporary password you were given.";
  if (password.length < MIN_PASSWORD_LENGTH) return MESSAGES.password;
  if (password !== confirm) return MESSAGES.confirm;
  if (password === current) return "Choose a new password, not the temporary one.";
  return "";
}

function useChangePassword() {
  const router = useRouter();
  const dispatch = useDispatch();
  const [fields, setFields] = useState(EMPTY);
  const [state, setState] = useState({ status: "idle", error: "" });
  const setField = (name) => (value) => setFields((f) => ({ ...f, [name]: value }));

  async function submit(e) {
    e.preventDefault();
    const problem = changeProblem(fields);
    if (problem) {
      setState({ status: "idle", error: problem });
      return;
    }
    setState({ status: "loading", error: "" });
    try {
      const res = await api.post("/auth/change-password", {
        currentPassword: fields.current, newPassword: fields.password,
      });
      dispatch(setUser(res.data.data.user));
      setState({ status: "done", error: "" });
      router.push("/dashboard");
    } catch (err) {
      setState({ status: "idle", error: getErrorMessage(err, "Could not change the password.") });
    }
  }

  async function signOut() {
    await dispatch(logoutUser());
    router.push("/login");
  }

  return {
    fields, setField, state, submit, signOut,
  };
}

// Shown after signing in with a password an admin set: pick one only you know.
export default function ChangePasswordForm() {
  const view = useChangePassword();
  const { fields, setField, state } = view;
  return (
    <form onSubmit={view.submit} noValidate>
      <Alert message={state.error} />
      <PasswordField
        label="Temporary password"
        value={fields.current}
        onChange={setField("current")}
        rise={3}
        autoComplete="current-password"
        placeholder="The one you were given"
      />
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
        <SubmitButton status={state.status} label="Save and continue" doneLabel="Saved" />
      </div>
      <p className="help rise" style={{ "--i": 7 }}>
        Not you?
        {" "}
        <button className="link" type="button" onClick={view.signOut}>Sign out</button>
      </p>
    </form>
  );
}
