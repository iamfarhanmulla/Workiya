import { useState } from "react";

// Usernames and emails are unique within one company. The API refuses a clash with 409 and one
// of these error codes; the message goes under the field it is about.
export const TAKEN = Object.freeze({
  USERNAME_TAKEN: Object.freeze({
    field: "username", message: "This username is already used in this company.",
  }),
  EMAIL_TAKEN: Object.freeze({
    field: "email", message: "This email is already used in this company.",
  }),
});

// { field, message } when the API refused a username or email already used in the company,
// else null. The API's own message wins over the default one.
export function takenError(err) {
  const response = err?.response;
  const taken = response?.status === 409 ? TAKEN[response.data?.errorCode] : null;
  if (!taken) return null;
  return { field: taken.field, message: response.data?.message || taken.message };
}

// Field messages from the API for a people form. fieldIds: { email: "user-email", ... } for the
// fields this form shows; a clash on a field it does not show stays a form-level error.
// showTaken(err) puts the message under the field, focuses it and returns true when it did.
export function useTakenErrors(fieldIds) {
  const [fieldErrors, setFieldErrors] = useState({});

  function showTaken(err) {
    const taken = takenError(err);
    const inputId = taken && fieldIds[taken.field];
    if (!inputId) return false;
    setFieldErrors({ [taken.field]: taken.message });
    document.getElementById(inputId)?.focus();
    return true;
  }

  // Editing a field (or saving again) takes its message away.
  const clearField = (key) => setFieldErrors((current) => (
    current[key] ? { ...current, [key]: "" } : current
  ));
  const clearAll = () => setFieldErrors({});

  return {
    fieldErrors, showTaken, clearField, clearAll,
  };
}

// The problem shown for an Excel import row: the API's text, else the message for its code.
export function rowProblem(result) {
  return result.problem || TAKEN[result.errorCode]?.message || "";
}
