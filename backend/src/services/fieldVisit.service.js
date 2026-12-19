// "Add a visit" during the day: a visit (activity, source FIELD) due now for one of the
// person's own listed clients, or a client they asked to add that is still waiting.
const db = require("../config/db");
const fieldVisitRepository = require("../repositories/fieldVisit.repository");
const dataRepository = require("../repositories/clientChangeData.repository");
const tourRulesRepository = require("../repositories/tourRules.repository");
const auditService = require("./audit.service");
const { tourRules } = require("./tourProgramPlan");
const { requireCompanyId } = require("./companyContext");
const { changeError, notFound } = require("./clientChangeErrors");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { LIST_STATUSES } = require("../constants/clientChanges");

// The visit type: the one the monthly plan rules name, else the company's first active one.
async function visitTypeFor(companyId) {
  const [rules, types] = await Promise.all([
    tourRules(companyId),
    tourRulesRepository.listActivityTypes(companyId),
  ]);
  const chosen = types.find((t) => t.id === rules.activityTypeId) || types[0];
  if (!chosen) {
    const message = "Create a visit type in Settings first.";
    throw new AppError(409, ERROR_CODES.VALIDATION_FAILED, message);
  }
  return chosen.id;
}

// Whether the client is one the person may visit now: their own active listed client, or
// their own waiting one.
async function visitable(companyId, user, account) {
  if (!account) return false;
  if (account.list_status === LIST_STATUSES.PENDING) return account.created_by === user.id;
  if (account.list_status !== LIST_STATUSES.LISTED || !account.is_active) return false;
  return fieldVisitRepository.isAssigned(companyId, account.id, user.id);
}

function auditVisit(context, companyId, activityId, accountId) {
  return auditService.log({
    eventType: AUDIT_EVENTS.ACTIVITY_CREATED,
    entityType: "Activity",
    entityId: activityId,
    companyId,
    performedBy: context.user.id,
    newValue: { accountId, source: "FIELD", assignedTo: context.user.id },
    ipAddress: context.ip,
    userAgent: context.userAgent,
  });
}

// POST /days/visits: { accountId } -> { activityId, accountId }.
async function addVisit(context, body) {
  const { user } = context;
  const companyId = requireCompanyId(user);
  const account = await dataRepository.findAccount(companyId, body.accountId);
  if (!(await visitable(companyId, user, account))) throw notFound("Client not found.");
  if (await fieldVisitRepository.openToday(companyId, user.id, account.id)) {
    throw changeError("VISIT_ALREADY_OPEN");
  }
  const activityTypeId = await visitTypeFor(companyId);
  const activityId = await db.withTransaction((tx) => fieldVisitRepository.insert(tx, {
    companyId, accountId: account.id, userId: user.id, activityTypeId,
  }));
  await auditVisit(context, companyId, activityId, account.id);
  return { activityId, accountId: account.id };
}

module.exports = {
  visitTypeFor, visitable, addVisit, auditVisit,
};
