// Audit log entries and plan events of monthly plans.
const audit = require("./audit.service");
const extras = require("../repositories/tourProgramExtras.repository");

// context: { user, ip, userAgent }.
function logTour(context, eventType, {
  companyId, entityType = "TOUR_PROGRAM", entityId, before = null, after = null,
}) {
  return audit.log({
    eventType,
    entityType,
    entityId,
    companyId,
    performedBy: context.user.id,
    oldValue: before,
    newValue: after,
    ipAddress: context.ip,
    userAgent: context.userAgent,
  });
}

// q: the transaction (or pool). values: { companyId, userId, planMonth, programId, date?, note?,
// by }.
function addEvent(q, event, values) {
  return extras.insertEvent(q, { ...values, event });
}

module.exports = { logTour, addEvent };
