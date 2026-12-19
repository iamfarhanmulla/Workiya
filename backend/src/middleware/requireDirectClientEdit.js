const { rulesFor } = require("../services/clientChangeRules.service");
const { needsApproval } = require("../services/clientChangeAccess");
const { ERROR_CODES, ERROR_MESSAGES } = require("../constants/errorCodes");
const { ROLES } = require("../constants/roles");
const { fail } = require("../utils/apiResponse");

// Client writes on /accounts (add, edit, switch on/off, delete): a Manager whose company says
// "managers' changes need approval" gets 409 CHANGE_NEEDS_APPROVAL and sends a client change
// request instead. Admins and everyone else pass (Role access still applies).
async function requireDirectClientEdit(req, res, next) {
  const { user } = req;
  if (!user || user.roleCode !== ROLES.MANAGER || !user.companyId) return next();
  if (!needsApproval(user, await rulesFor(user.companyId))) return next();
  return fail(
    res,
    409,
    ERROR_CODES.CHANGE_NEEDS_APPROVAL,
    ERROR_MESSAGES.CHANGE_NEEDS_APPROVAL,
  );
}

module.exports = { requireDirectClientEdit };
