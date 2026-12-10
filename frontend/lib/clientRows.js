// Checks every row of an "Import clients" file and lists spellings that need matching.
import { norm } from "./clientSheet";
import {
  EMAIL, areaOf, categoryOf, fieldValue,
} from "./clientCheck";

const text = (v) => (v instanceof Date ? v : String(v ?? "").trim());
const isBlank = (v) => v === "" || v === null || v === undefined;

function numberOrNull(raw, min, max) {
  if (isBlank(raw)) return { value: null };
  const n = Number(raw);
  return Number.isFinite(n) && n >= min && n <= max ? { value: n } : { problem: true };
}

// Base values of a row: { payload } or { problem }.
function baseOf(values) {
  const name = text(values.name);
  if (!name) return { problem: "Name is missing." };
  const email = text(values.email);
  if (email && !EMAIL.test(email)) return { problem: "Email is not valid." };
  const lat = numberOrNull(values.latitude, -90, 90);
  const lng = numberOrNull(values.longitude, -180, 180);
  if (lat.problem || lng.problem) return { problem: "Latitude / longitude are not valid." };
  return {
    payload: {
      name: name.slice(0, 200),
      phoneNumber: text(values.phoneNumber).slice(0, 30) || null,
      email: email || null,
      address: text(values.address).slice(0, 500) || null,
      city: text(values.city).slice(0, 100) || null,
      state: text(values.state).slice(0, 100) || null,
      latitude: lat.value,
      longitude: lng.value,
    },
  };
}

// The type's custom field values: { extraFields } or { problem } / { unknowns }.
function fieldsOfRow(values, fields, matchOf) {
  const extraFields = {};
  const unknowns = [];
  for (let i = 0; i < fields.length; i += 1) {
    const field = fields[i];
    const raw = values[`field:${field.fieldKey}`];
    if (isBlank(raw)) {
      if (field.isRequired) return { problem: `${field.label} is required.` };
    } else {
      const out = fieldValue(field, raw, matchOf);
      if (out.problem) return { problem: out.problem };
      if (out.unknown) unknowns.push({ kind: field.fieldKey, field, text: out.unknown });
      else if (out.value !== undefined) extraFields[field.fieldKey] = out.value;
    }
  }
  return { extraFields, unknowns };
}

// One row -> { status, problem, payload, newArea, unknowns }.
function checkRow(r, ref, matchOf) {
  const type = ref.types.find((x) => x.id === r.typeId);
  if (!type) return { status: "problem", problem: "Unknown client type: use the sheet names." };
  const base = baseOf(r.values);
  if (base.problem) return { status: "problem", problem: base.problem };
  const area = areaOf(r.values, ref.areas, ref.territory, ref.labels);
  if (area.problem) return { status: "problem", problem: area.problem };
  const fields = fieldsOfRow(r.values, ref.fieldsOf(type.id), matchOf);
  if (fields.problem) return { status: "problem", problem: fields.problem };
  const category = categoryOf(type, text(r.values.category), matchOf);
  const unknowns = [...fields.unknowns];
  if (category.unknown) {
    unknowns.push({ kind: `category:${type.id}`, type, text: category.unknown });
  }
  const payload = {
    ...base.payload,
    clientTypeId: type.id,
    categoryId: category.categoryId ?? null,
    areaId: area.areaId ?? null,
    extraFields: fields.extraFields,
  };
  if (unknowns.length) {
    return {
      status: "match",
      problem: "Match the spelling below.",
      payload,
      unknowns,
      newArea: area.newArea,
    };
  }
  return { status: area.newArea ? "new" : "ready", payload, newArea: area.newArea };
}

function noteUnknowns(list, unknown) {
  list.forEach((u) => {
    const key = `${u.kind}|${norm(u.text)}`;
    const entry = unknown.get(key) || {
      key,
      kind: u.kind,
      text: u.text,
      count: 0,
      label: u.field ? u.field.label : `Category (${u.type.singular})`,
      choices: u.field
        ? (u.field.options || []).map((o) => ({ value: o, label: o }))
        : (u.type.categories || []).map((c) => ({ value: c.id, label: c.name })),
    };
    entry.count += 1;
    unknown.set(key, entry);
  });
}

// rows: collectRows(). ref: { types, areas, fieldsOf(typeId), territory }.
// matches: { "<kind>|<normalised text>": chosen value or null (leave empty) }.
// Returns { rows: [{ sheet, row, name, status, problem, payload, newArea }], unknowns, summary }.
export default function checkClientRows(rows, ref, matches) {
  const matchOf = (kind, raw) => matches[`${kind}|${norm(raw)}`];
  const unknown = new Map();
  const seen = new Map();
  const checked = rows.map((r) => {
    const out = {
      sheet: r.sheet, row: r.row, name: text(r.values.name), ...checkRow(r, ref, matchOf),
    };
    if (out.unknowns) noteUnknowns(out.unknowns, unknown);
    if (out.status === "problem") return out;
    const { values } = r;
    const dupKey = [r.typeId, norm(values.name), norm(values.area), norm(values.branch)].join("|");
    if (seen.has(dupKey)) {
      return { ...out, status: "problem", problem: `Same as row ${seen.get(dupKey)}.` };
    }
    seen.set(dupKey, r.row);
    return out;
  });
  const newAreas = new Map();
  checked.filter((r) => r.newArea && r.status !== "problem")
    .forEach((r) => {
      newAreas.set(`${norm(r.newArea.branchName)}|${norm(r.newArea.name)}`, r.newArea);
    });
  const ready = checked.filter((r) => r.status === "ready" || r.status === "new").length;
  return {
    rows: checked,
    unknowns: [...unknown.values()],
    newAreas: [...newAreas.values()],
    summary: {
      total: checked.length, ready, problems: checked.length - ready, newAreas: newAreas.size,
    },
  };
}
