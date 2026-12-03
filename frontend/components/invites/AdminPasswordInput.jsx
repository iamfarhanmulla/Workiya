"use client";

import { TextField } from "@/components/FormFields";
import TempPasswordField from "./TempPasswordField";

// The password box of an admin's Add / Edit person form. Add: a suggested temporary password.
// Edit: an optional new one. Either way the person must replace it at their next sign-in.
export default function AdminPasswordInput({
  id, isEdit, value, onChange, showToast,
}) {
  if (!isEdit) {
    return (
      <TempPasswordField
        value={value}
        onChange={onChange}
        onCopied={() => showToast("Password copied.", "success")}
      />
    );
  }
  return (
    <TextField
      id={id}
      label="New password"
      type="password"
      autoComplete="new-password"
      hint="Leave blank to keep it. A new one must be changed at their next sign-in."
      value={value}
      onChange={onChange}
    />
  );
}

export function TempPasswordNotice() {
  return (
    <div className="wk-banner wk-banner--warning">
      <span className="material-symbols-outlined" aria-hidden="true">lock_reset</span>
      <span>
        At first sign-in they must choose a new password, so you won&apos;t know their real one.
      </span>
    </div>
  );
}
