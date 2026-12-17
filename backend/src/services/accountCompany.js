// users.company_id is NULL exactly for Super Admins: they belong to no company and have every
// right. A CHECK cannot enforce this (the role is a row in roles, reached through role_id), so
// the people screens keep the rule here: invites and imports always need a company, and
// these are the only places a role and a company are chosen together.
const AppError = require("../utils/AppError");
const { COMPANY_FIRST } = require("./companyContext");
const { ROLES } = require("../constants/roles");
const { ERROR_CODES } = require("../constants/errorCodes");

const ROLE_LOCKED = "A Super Admin belongs to no company, so this account cannot switch to or "
  + "from the Super Admin role. Add a new account instead.";

const isSuper = (roleCode) => roleCode === ROLES.SUPER_ADMIN;

// The company of a new account: none for a Super Admin, else the picked one (400 when none
// was picked).
function forNewAccount(roleCode, pickedCompanyId) {
  if (isSuper(roleCode)) return null;
  if (pickedCompanyId === null || pickedCompanyId === undefined) {
    throw new AppError(400, ERROR_CODES.COMPANY_REQUIRED, COMPANY_FIRST);
  }
  return pickedCompanyId;
}

// The company to save on an edit (null keeps the current one). A Super Admin stays without a
// company; nobody switches to or from the Super Admin role (400).
function forEdit(currentRoleCode, newRoleCode, pickedCompanyId) {
  if (isSuper(currentRoleCode) !== isSuper(newRoleCode)) {
    throw new AppError(400, ERROR_CODES.VALIDATION_FAILED, ROLE_LOCKED);
  }
  return isSuper(currentRoleCode) ? null : pickedCompanyId;
}

module.exports = { forNewAccount, forEdit, ROLE_LOCKED };
