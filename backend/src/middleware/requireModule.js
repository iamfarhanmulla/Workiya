const companyModuleService = require("../services/companyModule.service");
const { ERROR_CODES } = require("../constants/errorCodes");
const { ROLES } = require("../constants/roles");
const { MODULES } = require("../constants/modules");
const { fail } = require("../utils/apiResponse");

// Refuses a route when the signed-in user's company does not have the module switched on.
// The SUPER_ADMIN (WorKiya) works on every company and is never refused: data of a module
// that was switched off is kept and stays reachable for support.
// The returned middleware carries the module key so the API docs can show it.
function requireModule(key) {
  const module = MODULES.find((m) => m.key === key);
  if (!module) throw new Error(`Unknown module ${key}`);
  async function requireModuleOn(req, res, next) {
    if (!req.user || req.user.roleCode === ROLES.SUPER_ADMIN) return next();
    if (await companyModuleService.isEnabled(req.user.companyId, key)) return next();
    return fail(
      res,
      403,
      ERROR_CODES.MODULE_DISABLED,
      `${module.name} is not switched on for your company. Ask WorKiya to add it to your plan.`,
    );
  }
  requireModuleOn.module = key;
  return requireModuleOn;
}

module.exports = { requireModule };
