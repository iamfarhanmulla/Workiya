// "Reports to" for the Users page, where the role is chosen in the same form: an employee
// reports to a manager, a manager to a company admin or a higher manager, an admin to nobody.
const adminUsers = require("../repositories/adminUser.repository");
const teamService = require("./team.service");
const { toId } = require("./tenantScope");
const { ROLES } = require("../constants/roles");

const KIND_OF_ROLE = Object.freeze({ [ROLES.EMPLOYEE]: "employee", [ROLES.MANAGER]: "manager" });

// The manager id to save. roleId / companyId left out (an edit that keeps them): the person's
// current ones. Throws a 400 AppError when the choice does not fit the role.
async function managerFor({
  actor, personId, roleId, companyId, managerId,
}) {
  let role = toId(roleId);
  let company = toId(companyId);
  if ((role === null || company === null) && personId) {
    const current = await adminUsers.findById("user", actor, personId);
    role = role ?? current?.RoleId ?? null;
    company = company ?? current?.CompanyId ?? null;
  }
  const kind = role === null ? undefined : KIND_OF_ROLE[await adminUsers.roleCodeOf(role)];
  if (!kind) return null;
  const boss = toId(managerId);
  await teamService.checkPlacement(company, kind, personId, { managerId: boss });
  return boss;
}

module.exports = { managerFor };
