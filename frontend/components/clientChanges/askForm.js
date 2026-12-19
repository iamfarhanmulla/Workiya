// Form helpers for asking to add or change a client. The form keeps strings ("" for none);
// the request body sends trimmed text, numbers for ids and null for blanks.
import { fieldsForType } from "@/app/dashboard/accounts/_components/accountForm";

export const TEXT_FIELDS = Object.freeze(["name", "phoneNumber", "email", "address", "city"]);
export const ID_FIELDS = Object.freeze(["clientTypeId", "categoryId", "areaId"]);
const ALL_FIELDS = [...TEXT_FIELDS, ...ID_FIELDS];

const str = (v) => (v === null || v === undefined ? "" : String(v));

export function blankAsk({ clientTypeId = "", areaId = "", name = "" } = {}) {
  return {
    ...Object.fromEntries(ALL_FIELDS.map((k) => [k, ""])),
    clientTypeId: str(clientTypeId),
    areaId: str(areaId),
    name,
    extraFields: {},
  };
}

// The form for a client as it is now (or a form from the client form, e.g. after a 409).
export function fromAccount(account) {
  return {
    ...Object.fromEntries(ALL_FIELDS.map((k) => [k, str(account[k])])),
    extraFields: { ...(account.extraFields || {}) },
  };
}

const sameExtra = (a = {}, b = {}) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => str(a[k]).trim() === str(b[k]).trim());
};

// The fields whose value differs from the client as it is now (base).
export function changedKeys(base, form) {
  const keys = ALL_FIELDS.filter((k) => str(base[k]).trim() !== str(form[k]).trim());
  if (!sameExtra(base.extraFields, form.extraFields)) keys.push("extraFields");
  return keys;
}

// Values of the custom fields that apply to the form's client type.
function extraFor(form, customFields) {
  const shown = fieldsForType(customFields || [], form.clientTypeId);
  return Object.fromEntries(shown
    .filter((f) => Object.hasOwn(form.extraFields || {}, f.fieldKey))
    .map((f) => [f.fieldKey, form.extraFields[f.fieldKey]]));
}

function bodyValue(form, key, customFields) {
  if (key === "extraFields") return extraFor(form, customFields);
  const value = str(form[key]).trim();
  if (ID_FIELDS.includes(key)) return value === "" ? null : Number(value);
  return value === "" ? null : value;
}

// The request's fields: every field (keys left out) or only the given keys.
export function toFields(form, customFields, keys = [...ALL_FIELDS, "extraFields"]) {
  return Object.fromEntries(keys.map((k) => [k, bodyValue(form, k, customFields)]));
}

// The duplicate check's input for the form; excludeAccountId: the client being changed.
export function dupInput(form, excludeAccountId = null) {
  const id = (v) => (v ? Number(v) : null);
  return {
    name: form.name.trim(),
    phoneNumber: form.phoneNumber.trim() || null,
    areaId: id(form.areaId),
    clientTypeId: id(form.clientTypeId),
    ...(excludeAccountId ? { excludeAccountId } : {}),
  };
}

// Worth asking the server: a name of 3 letters or a phone number of 6 digits.
export function worthChecking(input) {
  const digits = (input.phoneNumber || "").replace(/\D/g, "");
  return input.name.length >= 3 || digits.length >= 6;
}

// What is missing before sending, or "" when the form can go.
export function askProblem(form, { reasonRequired = false, reason = "", areaRequired = false }) {
  if (!form.name.trim()) return "Name is required.";
  if (areaRequired && !form.areaId) return "Choose the area.";
  if (reasonRequired && !reason.trim()) return "Say why it changes.";
  return "";
}

// The visits a month a category needs (null when not set). categories: the type's categories.
export function visitsFor(categories, categoryId) {
  const cat = categories.find((c) => String(c.id) === String(categoryId));
  return cat?.visitsPerMonth ?? null;
}

// The form with a client type: the picked one, else the first of the company's types.
export function withType(form, types) {
  if (form.clientTypeId || !types.length) return form;
  return { ...form, clientTypeId: String(types[0].id) };
}
