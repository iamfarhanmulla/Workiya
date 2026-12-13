const { can } = require("../services/access");
const { ERROR_CODES } = require("../constants/errorCodes");
const { PERMISSION_MODULES, ACTIONS } = require("../constants/permissions");
const { fail } = require("../utils/apiResponse");

// Refuses the route unless the signed-in person may take `action` in `moduleKey` (Role
// access). Super Admin and Company Admin always may. Whose data they reach is applied by the
// services (scopeOf). The returned middleware carries both so the API docs can show them.
function requirePermission(moduleKey, action) {
  const module = PERMISSION_MODULES.find((m) => m.key === moduleKey);
  if (!module || !module.actions.includes(action) || !ACTIONS[action]) {
    throw new Error(`Unknown permission ${moduleKey}.${action}`);
  }
  function requirePermissionFor(req, res, next) {
    if (can(req.user, moduleKey, action)) return next();
    return fail(
      res,
      403,
      ERROR_CODES.FORBIDDEN,
      "You do not have permission to perform this action.",
    );
  }
  requirePermissionFor.permission = `${moduleKey}.${action}`;
  return requirePermissionFor;
}

module.exports = { requirePermission };
