// Checking what a client change request asks for: the fields of a new client, the fields an
// edit really changes (with names for ids), and that the client's type, category, area and
// custom fields are valid. Uses the same checks as the client form.
const infoRepository = require("../repositories/clientChangeInfo.repository");
const { checkedClassification, checkedExtraFields } = require("./account.service");
const { getFeatures } = require("./companySetup.service");
const { toExtraFields } = require("./dto/account.dto");
const { invalid } = require("./clientChangeErrors");
const { CLIENT_FIELDS, FIELD_NAMES } = require("../constants/clientChanges");

const ID_FIELDS = Object.freeze({
  clientTypeId: "types", categoryId: "categories", areaId: "areas",
});

// Only the known fields that were sent.
function pickFields(fields) {
  const source = fields || {};
  return Object.fromEntries(FIELD_NAMES.filter((key) => source[key] !== undefined)
    .map((key) => [key, source[key]]));
}

// JSON with sorted object keys, so equal values compare equal.
function stable(value) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stable(value[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

// The stored value of a field on an accounts row (snake_case).
function storedValue(account, key) {
  if (key === "extraFields") return toExtraFields(account.extra_fields);
  return account[CLIENT_FIELDS[key]] ?? null;
}

// Fields of a NEW client: a name and a client type, and an area when the company uses
// territory. -> the checked fields.
async function forNew(companyId, fields) {
  const picked = pickFields(fields);
  if (!picked.name || !String(picked.name).trim()) throw invalid("Name is required.");
  if (!picked.clientTypeId) throw invalid("Choose a client type.");
  const { territory } = await getFeatures(companyId);
  if (territory && !picked.areaId) throw invalid("Choose an area.");
  const classification = await checkedClassification(companyId, picked, null);
  const extraFields = await checkedExtraFields(
    companyId,
    picked.extraFields,
    undefined,
    classification.clientTypeId,
  );
  return {
    ...picked, ...classification, name: String(picked.name).trim(), extraFields,
  };
}

// The checked new values of an edit, on top of the stored client.
async function checkedEdit(companyId, account, picked) {
  const classification = await checkedClassification(companyId, picked, account);
  const values = { ...picked, ...classification };
  if (picked.extraFields !== undefined) {
    values.extraFields = await checkedExtraFields(
      companyId,
      picked.extraFields,
      toExtraFields(account.extra_fields),
      classification.clientTypeId,
    );
  }
  return values;
}

// Names for the id fields of changes, as fromLabel / toLabel.
async function withLabels(companyId, changes) {
  const ids = { types: [], categories: [], areas: [] };
  Object.entries(changes).forEach(([key, change]) => {
    if (!ID_FIELDS[key]) return;
    [change.from, change.to].filter(Boolean).forEach((id) => ids[ID_FIELDS[key]].push(id));
  });
  const names = await infoRepository.labels(companyId, ids);
  return Object.fromEntries(Object.entries(changes).map(([key, change]) => {
    if (!ID_FIELDS[key]) return [key, change];
    const map = names[ID_FIELDS[key]];
    return [key, {
      ...change, fromLabel: map.get(change.from) ?? null, toLabel: map.get(change.to) ?? null,
    }];
  }));
}

// An EDIT: only the fields that differ from the stored client. -> { field: { from, to } }.
async function forEdit(companyId, account, fields) {
  const picked = pickFields(fields);
  if (picked.name !== undefined && !String(picked.name || "").trim()) {
    throw invalid("Name is required.");
  }
  const values = await checkedEdit(companyId, account, picked);
  const changes = {};
  Object.keys(picked).forEach((key) => {
    const from = storedValue(account, key);
    const to = values[key] ?? null;
    if (stable(from) !== stable(to)) changes[key] = { from, to };
  });
  if (Object.keys(changes).length === 0) throw invalid("Change at least one detail.");
  return withLabels(companyId, changes);
}

// The values of the approved fields of an EDIT, checked again against the client as it is now
// (a category must still fit the client type). -> { field: value }.
async function approvedValues(companyId, account, changes, keys) {
  const picked = Object.fromEntries(keys.map((key) => [key, changes[key].to]));
  const classification = await checkedClassification(companyId, picked, account);
  const values = { ...picked };
  ["clientTypeId", "categoryId", "areaId"].forEach((key) => {
    if (picked[key] !== undefined) values[key] = classification[key];
  });
  return values;
}

module.exports = {
  pickFields, stable, storedValue, forNew, forEdit, approvedValues, withLabels,
};
