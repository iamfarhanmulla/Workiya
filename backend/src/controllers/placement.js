// Shared by the employee and manager controllers: where a person sits in the organisation
// (reports to, designation, HQ, areas), checked before saving and areas saved after.
const teamService = require("../services/team.service");
const companyMove = require("../services/companyMove.service");
const reportsTo = require("../services/reportsTo.service");
const adminUsers = require("../repositories/adminUser.repository");
const { toId } = require("../services/tenantScope");
const AppError = require("../utils/AppError");
const { fail } = require("../utils/apiResponse");

function idList(value) {
  if (!Array.isArray(value)) {
    return undefined;
  }
  return value.map(Number).filter((n) => Number.isInteger(n) && n > 0);
}

function placementOf(body) {
  return {
    managerId: toId(body.managerId),
    designationId: toId(body.designationId),
    branchId: toId(body.branchId),
    areaIds: idList(body.areaIds),
  };
}

// The company the person is in: the one resolved from the request, or (a SUPER_ADMIN
// editing without naming one) the person's current company.
async function companyOfPerson(kind, actor, companyId, personId) {
  if (companyId !== null && companyId !== undefined) {
    return companyId;
  }
  const row = personId ? await adminUsers.findById(kind, actor, personId) : null;
  return row ? row.CompanyId : null;
}

// Runs check(); a 400 AppError is sent as the response and null returned instead.
async function orReject(res, check) {
  try {
    return await check();
  } catch (err) {
    if (err instanceof AppError && err.status === 400) {
      fail(res, 400, err.errorCode, err.message);
      return null;
    }
    throw err;
  }
}

// Sends 400 with the reason and returns false when the placement does not fit.
async function checkOrReject(res, companyId, kind, personId, placement) {
  const done = await orReject(res, async () => {
    await teamService.checkPlacement(companyId, kind, personId, placement);
    return true;
  });
  return Boolean(done);
}

// A change of company: { moving } when allowed; null after sending 400 when the person
// has saved work in their current company.
function checkMoveOrReject(res, personId, toCompanyId) {
  return orReject(res, () => companyMove.checkMove(personId, toCompanyId));
}

function saveAreas(req, companyId, personId, areaIds) {
  return teamService.saveAreas({
    companyId,
    userId: req.user.id,
    ip: req.ip,
    userAgent: (req.get("user-agent") || "").slice(0, 500),
  }, personId, areaIds);
}

// The Users page's "Reports to": { managerId } to save, or null after sending 400.
function reportsToOrReject(res, args) {
  return orReject(res, async () => ({ managerId: await reportsTo.managerFor(args) }));
}

module.exports = {
  placementOf, companyOfPerson, checkOrReject, checkMoveOrReject, reportsToOrReject, saveAreas,
};
