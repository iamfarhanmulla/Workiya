// Checks the rows of an "Import clients" file before anything is saved. Pure: the caller
// passes the company's types, areas and fields, plus the spelling matches the admin chose.
import { norm } from "./clientSheet";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const pad = (n) => String(n).padStart(2, "0");

function dayMonth(month, day) {
  return month >= 1 && month <= 12 && day >= 1 && day <= DAYS[month - 1]
    ? `${pad(month)}-${pad(day)}` : null;
}

// "14 Jul", "14-Jul-1975", "14/07", "14/07/1975", "1975-07-14", an Excel date -> "MM-DD".
export function toDayMonth(raw) {
  if (raw instanceof Date) return dayMonth(raw.getUTCMonth() + 1, raw.getUTCDate());
  const text = String(raw).trim().toLowerCase();
  let m = /^(\d{1,2})[\s\-/.]*([a-z]{3})[a-z]*(?:[\s\-/.,]+\d{2,4})?$/.exec(text);
  if (m) return dayMonth(MONTHS.indexOf(m[2]) + 1, Number(m[1]));
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (m) return dayMonth(Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-]\d{2,4})?$/.exec(text);
  return m ? dayMonth(Number(m[2]), Number(m[1])) : null;
}

// "14/07/2026", "2026-07-14" or an Excel date -> "2026-07-14".
export function toIsoDate(raw) {
  if (raw instanceof Date) return raw.toISOString().slice(0, 10);
  const text = String(raw).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  return m ? `${m[3]}-${pad(m[2])}-${pad(m[1])}` : null;
}

const YES = new Set(["yes", "y", "true", "1"]);
const NO = new Set(["no", "n", "false", "0"]);

// A custom field value from the sheet: { value } or { problem } or { unknown } (a list value
// that needs matching). matchOf(fieldKey, text) -> the chosen option, null or undefined.
function fieldValue(field, raw, matchOf) {
  const text = raw instanceof Date ? raw : String(raw).trim();
  const bad = (hint) => ({ problem: `${field.label}: ${hint}` });
  switch (field.dataType) {
    case "DAY_MONTH": {
      const value = toDayMonth(text);
      return value ? { value } : bad("use a date like 14 Jul.");
    }
    case "DATE": {
      const value = toIsoDate(text);
      return value ? { value } : bad("use a date like 14/07/2026.");
    }
    case "NUMBER": {
      const value = Number(text);
      return Number.isFinite(value) ? { value } : bad("use a number.");
    }
    case "BOOLEAN": {
      const key = norm(text);
      if (YES.has(key)) return { value: true };
      return NO.has(key) ? { value: false } : bad("use Yes or No.");
    }
    case "SELECT": {
      const option = (field.options || []).find((o) => norm(o) === norm(text));
      if (option) return { value: option };
      const chosen = matchOf(field.fieldKey, text);
      if (chosen === undefined) return { unknown: text };
      return chosen === null ? {} : { value: chosen };
    }
    default: return { value: String(text) };
  }
}

// Category of a row: { categoryId } or { unknown } (needs matching).
function categoryOf(type, raw, matchOf) {
  if (!raw) return { categoryId: null };
  const found = (type?.categories || []).find((c) => norm(c.name) === norm(raw));
  if (found) return { categoryId: found.id };
  const chosen = matchOf(`category:${type?.id}`, raw);
  if (chosen === undefined) return { unknown: raw };
  return { categoryId: chosen };
}

// The area of a row: an existing one, a new one to create, or a problem.
function areaOf(values, areas, territory) {
  const area = String(values.area || "").trim();
  const branch = String(values.branch || "").trim();
  if (!area) return territory ? { problem: "Area is missing." } : { areaId: null };
  const same = areas.filter((a) => norm(a.name) === norm(area));
  const exact = same.find((a) => !branch || norm(a.branchName) === norm(branch));
  if (exact && (branch || same.length === 1)) return { areaId: exact.id };
  if (!branch) return { problem: `New area "${area}" needs an HQ.` };
  return { newArea: { name: area, branchName: branch } };
}

export {
  fieldValue, categoryOf, areaOf, EMAIL,
};
