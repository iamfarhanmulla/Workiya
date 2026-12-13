const permissionRepository = require("../repositories/permission.repository");
const { mergeAccess } = require("../services/access");
const { CONFIGURABLE_ROLES } = require("../constants/permissions");

// After authenticate: a Manager's or Employee's access in their company goes on
// req.user.access (defaults plus the company's changes), read once per request. The Company
// Admin and the Super Admin are never limited, so nothing is read for them.
async function loadAccess(req, _res, next) {
  const { user } = req;
  if (!user || !CONFIGURABLE_ROLES.includes(user.roleCode) || !user.companyId) return next();
  const rows = await permissionRepository.listForRole(user.companyId, user.roleCode);
  req.user = { ...user, access: mergeAccess(user.roleCode, rows) };
  return next();
}

module.exports = { loadAccess };
