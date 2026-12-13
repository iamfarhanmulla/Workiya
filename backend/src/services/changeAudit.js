// Audit entries for changes made through the people and company screens: who changed what,
// with only the fields that changed. Passwords are never read or recorded. An audit failure
// is logged and never fails the change itself.
const adminUsers = require("../repositories/adminUser.repository");
const companies = require("../repositories/company.repository");
const auditService = require("./audit.service");
const logger = require("../utils/logger");
const { AUDIT_EVENTS } = require("../constants/auditEvents");

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const pick = (row, keys) => Object.fromEntries(keys.map((k) => [k, row?.[k] ?? null]));

// { oldValue, newValue } holding only the fields that differ; null when nothing changed.
function changes(before, after) {
  const keys = [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])]
    .filter((k) => !same(before?.[k], after?.[k]));
  return keys.length === 0 ? null : { oldValue: pick(before, keys), newValue: pick(after, keys) };
}

// created: everything after; deleted: everything before; otherwise only what changed.
function valuesFor(kind, before, after) {
  if (kind === "created") return { oldValue: null, newValue: after };
  if (kind === "deleted") return { oldValue: before, newValue: { isDeleted: true } };
  return changes(before, after);
}

function write(req, entry) {
  return auditService.log({
    ...entry,
    performedBy: req.user?.id ?? null,
    ipAddress: req.ip,
    userAgent: (req.get?.("user-agent") || "").slice(0, 500),
  });
}

const PERSON_EVENTS = Object.freeze({
  created: AUDIT_EVENTS.USER_CREATED,
  updated: AUDIT_EVENTS.USER_UPDATED,
  status: AUDIT_EVENTS.USER_STATUS_CHANGED,
  deleted: AUDIT_EVENTS.USER_DELETED,
});

// The person before a change (null if it cannot be read: the change still goes ahead).
async function personBefore(id) {
  try {
    return await adminUsers.auditSnapshot(id);
  } catch (err) {
    logger.error({ err, id }, "Audit: could not read the person before the change");
    return null;
  }
}

// kind: created | updated | status | deleted. before: from personBefore (not for created).
async function person(req, kind, id, before = null) {
  try {
    const after = kind === "deleted" ? before : await adminUsers.auditSnapshot(id);
    const values = valuesFor(kind, before, after);
    if (!values) return;
    await write(req, {
      eventType: PERSON_EVENTS[kind],
      entityType: "User",
      entityId: id,
      companyId: after?.companyId ?? before?.companyId ?? null,
      ...values,
    });
  } catch (err) {
    logger.error({ err, id }, "Audit: could not record the person change");
  }
}

const COMPANY_EVENTS = Object.freeze({
  created: AUDIT_EVENTS.COMPANY_CREATED,
  updated: AUDIT_EVENTS.COMPANY_UPDATED,
  status: AUDIT_EVENTS.COMPANY_STATUS_CHANGED,
  deleted: AUDIT_EVENTS.COMPANY_DELETED,
});

// The company columns worth recording (the list screen's row has counts too).
function companyFields(row) {
  if (!row) return null;
  return {
    name: row.Name,
    key: row.Key,
    contactEmail: row.ContactEmail,
    contactPhone: row.ContactPhone,
    address: row.Address,
    city: row.City,
    country: row.Country,
    plan: row.Plan,
    isActive: row.IsActive,
  };
}

async function companyBefore(id) {
  try {
    return companyFields(await companies.findById(id));
  } catch (err) {
    logger.error({ err, id }, "Audit: could not read the company before the change");
    return null;
  }
}

// kind: created | updated | status | deleted. extra: added to a created company's entry
// (its industry). Deleted companies cannot be read again, so their entry uses before.
async function company(req, kind, id, before = null, extra = {}) {
  try {
    const after = kind === "deleted" ? before : companyFields(await companies.findById(id));
    const values = valuesFor(kind, before, after && { ...after, ...extra });
    if (!values) return;
    await write(req, {
      eventType: COMPANY_EVENTS[kind],
      entityType: "Company",
      entityId: id,
      companyId: Number(id),
      ...values,
    });
  } catch (err) {
    logger.error({ err, id }, "Audit: could not record the company change");
  }
}

module.exports = {
  changes, personBefore, person, companyBefore, company,
};
