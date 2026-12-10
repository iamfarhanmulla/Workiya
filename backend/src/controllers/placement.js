// Shared by the employee and manager controllers: where a person sits in the organisation
// (reports to, designation, HQ, areas), checked before saving and areas saved after.
const teamService = require("../services/team.service");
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

// Sends 400 with the reason and returns false when the placement does not fit.
async function checkOrReject(res, companyId, kind, personId, placement) {
  try {
    await teamService.checkPlacement(companyId, kind, personId, placement);
    return true;
  } catch (err) {
    if (err instanceof AppError && err.status === 400) {
      fail(res, 400, err.errorCode, err.message);
      return false;
    }
    throw err;
  }
}

function saveAreas(req, companyId, personId, areaIds) {
  return teamService.saveAreas({
    companyId,
    userId: req.user.id,
    ip: req.ip,
    userAgent: (req.get("user-agent") || "").slice(0, 500),
  }, personId, areaIds);
}

module.exports = {
  placementOf, companyOfPerson, checkOrReject, saveAreas,
};
