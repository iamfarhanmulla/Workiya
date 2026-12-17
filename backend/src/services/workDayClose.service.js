const workDayCloseRepository = require("../repositories/workDayClose.repository");
const workDayVisitsRepository = require("../repositories/workDayVisits.repository");
const auditService = require("./audit.service");
const { dayKm } = require("./dayKm");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { DEFAULT_RULES } = require("../constants/dayRules");

// Days someone forgot to end: closed by the nightly job, or lazily when the person opens
// their day. The person then checks and sends them ("Check & send").

const MAX_IDS_IN_AUDIT = 200;

function groupByCompany(rows) {
  const groups = new Map();
  rows.forEach((row) => {
    groups.set(row.company_id, [...(groups.get(row.company_id) || []), row]);
  });
  return groups;
}

// Worked-out km (start point and the visits; a closed day has no end point).
async function fillKm(companyId, days) {
  const counted = days.filter((d) => d.km_rule);
  const points = await workDayVisitsRepository.checkInPoints(companyId, counted.map((d) => d.id));
  const kms = counted.map((day) => ({
    id: day.id,
    km: dayKm(
      { latitude: day.start_latitude, longitude: day.start_longitude },
      points.filter((p) => p.day_id === day.id),
      null,
    ),
  })).filter((k) => k.km !== null);
  await workDayCloseRepository.setKmAuto(companyId, kms);
}

function auditClosed(companyId, days, requestCtx) {
  return auditService.log({
    eventType: AUDIT_EVENTS.DAY_AUTO_CLOSED,
    entityType: "WorkDay",
    entityId: null,
    companyId,
    performedBy: null,
    newValue: { count: days.length, dayIds: days.slice(0, MAX_IDS_IN_AUDIT).map((d) => d.id) },
    ipAddress: requestCtx.ipAddress || null,
    userAgent: requestCtx.userAgent || null,
  });
}

// Closes stale open days (companyId / userId null = all) and writes one audit entry per
// company. Returns { closed, companies }.
async function closeStale({ companyId = null, userId = null, requestCtx = {} } = {}) {
  const rows = await workDayCloseRepository.closeStale({
    companyId, userId, defaultCloseAt: DEFAULT_RULES.autoCloseAt,
  });
  const groups = groupByCompany(rows);
  // eslint-disable-next-line no-restricted-syntax -- companies one after another
  for (const [company, days] of groups) {
    // eslint-disable-next-line no-await-in-loop -- small batches, keeps the pool free
    await fillKm(company, days);
    // eslint-disable-next-line no-await-in-loop -- one entry per company
    await auditClosed(company, days, requestCtx);
  }
  return { closed: rows.length, companies: groups.size };
}

// Nightly cron: every company.
function autoCloseAll(requestCtx = {}) {
  return closeStale({ requestCtx });
}

// When a person opens their day: their own stale days only.
function closeStaleForUser(companyId, userId) {
  return closeStale({ companyId, userId });
}

module.exports = { closeStale, autoCloseAll, closeStaleForUser };
