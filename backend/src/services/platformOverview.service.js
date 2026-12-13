// The Super Admin dashboard: totals across every company, completed visits per week and the
// latest platform changes. What needs attention comes with the company list (companyHealth).
const platformRepository = require("../repositories/platform.repository");
const auditLogRepository = require("../repositories/auditLog.repository");
const { toDto } = require("./auditLog.service");
const { AUDIT_EVENTS } = require("../constants/auditEvents");

const RECENT_EVENTS = Object.freeze([
  AUDIT_EVENTS.COMPANY_CREATED,
  AUDIT_EVENTS.COMPANY_STATUS_CHANGED,
  AUDIT_EVENTS.COMPANY_PLAN_CHANGED,
  AUDIT_EVENTS.COMPANY_MODULES_CHANGED,
  AUDIT_EVENTS.PERMISSION_CHANGED,
  AUDIT_EVENTS.USER_INVITED,
  AUDIT_EVENTS.USER_IMPORTED,
]);
const RECENT_COUNT = 6;

// Change from last month as a whole percent; null when last month had none.
function change(now, before) {
  return before > 0 ? Math.round(((now - before) / before) * 100) : null;
}

async function overview() {
  const [totals, weekly, recent] = await Promise.all([
    platformRepository.totals(),
    platformRepository.weeklyVisits(8),
    auditLogRepository.search(
      { eventTypes: [...RECENT_EVENTS] },
      { limit: RECENT_COUNT, offset: 0 },
    ),
  ]);
  return {
    totals: { ...totals, visitsChange: change(totals.visitsThisMonth, totals.visitsLastMonth) },
    weekly: weekly.map((w) => ({ weekStart: w.weekStart, label: w.label, visits: w.visits })),
    recent: recent.map(toDto),
  };
}

module.exports = { overview, RECENT_EVENTS };
