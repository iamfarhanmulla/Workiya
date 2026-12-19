// Audit log entries of client change requests (CLIENT_CHANGE_*).
const audit = require("./audit.service");

const ENTITY_TYPE = "CLIENT_CHANGE_REQUEST";

// context: { user, ip, userAgent }.
function logChange(context, eventType, {
  companyId, entityId, before = null, after = null,
}) {
  return audit.log({
    eventType,
    entityType: ENTITY_TYPE,
    entityId,
    companyId,
    performedBy: context.user.id,
    oldValue: before,
    newValue: after,
    ipAddress: context.ip,
    userAgent: context.userAgent,
  });
}

module.exports = { logChange, ENTITY_TYPE };
