const { ROLES } = require("../constants/roles");
const adminUsers = require("../repositories/adminUser.repository");
const passwordService = require("../services/password.service");
const passwordReset = require("../services/passwordReset.service");
const { resolveCompanyId, toId } = require("../services/tenantScope");
const logger = require("../utils/logger");
const changeAudit = require("../services/changeAudit");
const seatLimit = require("../services/seatLimit.service");
const uniqueness = require("../services/userUniqueness");
const { COMPANY_FIRST } = require("../services/companyContext");
const placement = require("./placement");

const { EMPLOYEE } = adminUsers.KINDS;
const ASSIGN_FORBIDDEN = {
  success: false,
  message: "You are not allowed to assign this role or company.",
};
const NOT_FOUND = { success: false, message: "Employee not found." };
// A Super Admin belongs to no company, so they pick one for a new account.
const COMPANY_REQUIRED = {
  success: false, message: COMPANY_FIRST, errorCode: "COMPANY_REQUIRED",
};
const DB_ERROR = { success: false, message: "Database error." };
const FIRST_NAME_REQUIRED = { success: false, message: "First name is required." };
const PASSWORD_RULE = `Password must be at least ${passwordService.MIN_PASSWORD_LENGTH} `
  + "characters.";

// GET /api/v1/employees
async function getAll(req, res) {
  try {
    return res.json({ success: true, data: await adminUsers.list(EMPLOYEE, req.user) });
  } catch (err) {
    logger.error({ err }, "employees getAll error");
    return res.status(500).json(DB_ERROR);
  }
}

// GET /api/v1/employees/:id
async function getById(req, res) {
  try {
    const row = await adminUsers.findById(EMPLOYEE, req.user, req.params.id);
    if (!row) return res.status(404).json(NOT_FOUND);
    return res.json({ success: true, data: row });
  } catch (err) {
    logger.error({ err }, "employees getById error");
    return res.status(500).json(DB_ERROR);
  }
}

// New passwords are stored as Argon2id. username: from uniqueness.defaultUsername.
async function insertEmployee(body, companyId, actor, username) {
  const roleId = await adminUsers.roleIdByCode(ROLES.EMPLOYEE);
  if (roleId === null) {
    throw new Error(`Role ${ROLES.EMPLOYEE} is missing from the roles table.`);
  }
  const hashed = await passwordService.hashPassword(body.password);
  return adminUsers.insert({
    ...hashed,
    mustChangePassword: true,
    companyId,
    roleId,
    managerId: body.managerId,
    username,
    email: body.email,
    firstName: body.firstName,
    middleName: body.middleName,
    lastName: body.lastName,
    displayName: body.displayName,
    phoneNumber: body.phoneNumber,
    designationId: body.designationId,
    branchId: body.branchId,
    createdBy: actor.id,
  });
}

// POST /api/v1/employees
async function create(req, res) {
  const { email, password } = req.body;
  if (!email) return res.status(400).json({ success: false, message: "Email is required." });
  if (!String(req.body.firstName ?? "").trim()) return res.status(400).json(FIRST_NAME_REQUIRED);
  if (!passwordService.isAcceptablePassword(password)) {
    return res.status(400).json({ success: false, message: PASSWORD_RULE });
  }
  const company = resolveCompanyId(req.user, req.body.companyId);
  if (!company.allowed) return res.status(403).json(ASSIGN_FORBIDDEN);
  if (company.companyId === null) return res.status(400).json(COMPANY_REQUIRED);

  try {
    await uniqueness.assertAvailable({ companyId: company.companyId, email });
    const place = placement.placementOf(req.body);
    if (!(await placement.checkOrReject(res, company.companyId, "employee", null, place))) {
      return res;
    }
    await seatLimit.assertSeatsFree(company.companyId);
    const username = await uniqueness.defaultUsername(company.companyId, email);
    const id = await insertEmployee(req.body, company.companyId, req.user, username);
    await placement.saveAreas(req, company.companyId, id, place.areaIds);
    await changeAudit.person(req, "created", id);
    return res.status(201).json({ success: true, message: "Employee created.", id });
  } catch (err) {
    const known = uniqueness.knownError(err);
    if (known) {
      return res.status(known.status).json({
        success: false, message: known.message, errorCode: known.errorCode,
      });
    }
    logger.error({ err }, "employees create error");
    return res.status(500).json(DB_ERROR);
  }
}

function updateValues(body, companyId) {
  return {
    firstName: body.firstName,
    middleName: body.middleName,
    lastName: body.lastName,
    displayName: body.displayName,
    email: body.email,
    phoneNumber: body.phoneNumber,
    companyId,
    managerId: toId(body.managerId),
    designationId: toId(body.designationId),
    branchId: toId(body.branchId),
    isActive: body.isActive,
  };
}

// PUT /api/v1/employees/:id
async function update(req, res) {
  const company = resolveCompanyId(req.user, req.body.companyId);
  if (!company.allowed) return res.status(403).json(ASSIGN_FORBIDDEN);
  const newPassword = passwordReset.readNewPassword(req.body);
  if (newPassword.error) {
    return res.status(400).json({ success: false, message: newPassword.error });
  }
  const { id } = req.params;
  try {
    const place = placement.placementOf(req.body);
    if (!(await placement.checkMoveOrReject(res, id, company.companyId))) return res;
    const companyId = await placement.companyOfPerson(EMPLOYEE, req.user, company.companyId, id);
    if (!(await placement.checkOrReject(res, companyId, "employee", id, place))) {
      return res;
    }
    const values = updateValues(req.body, company.companyId);
    const before = await changeAudit.personBefore(id);
    // Unique in the company they end up in (the username too, in case they move).
    await uniqueness.assertAvailable({
      companyId: companyId ?? before?.companyId ?? null,
      username: before?.username,
      email: values.email,
      excludeUserId: Number(id),
    });
    if (before && !before.isActive && seatLimit.turnsOn(values.isActive)) {
      await seatLimit.assertSeatsFree(companyId);
    }
    if (!(await adminUsers.update(EMPLOYEE, req.user, id, values))) {
      return res.status(404).json(NOT_FOUND);
    }
    await placement.saveAreas(req, companyId, id, place.areaIds);
    await changeAudit.person(req, "updated", id, before);
    if (newPassword.password) {
      await passwordReset.resetPassword(req.user, id, newPassword.password, req, companyId);
    }
    const message = passwordReset.updatedMessage("Employee", Boolean(newPassword.password));
    return res.json({ success: true, message });
  } catch (err) {
    const known = uniqueness.knownError(err);
    if (known) {
      return res.status(known.status).json({
        success: false, message: known.message, errorCode: known.errorCode,
      });
    }
    logger.error({ err }, "employees update error");
    return res.status(500).json(DB_ERROR);
  }
}

// PATCH /api/v1/employees/:id/status
async function toggleStatus(req, res) {
  const { isActive } = req.body;
  if (isActive === undefined) {
    return res.status(400).json({ success: false, message: "isActive is required." });
  }
  try {
    const before = await changeAudit.personBefore(req.params.id);
    if (before && !before.isActive && isActive) {
      await seatLimit.assertSeatsFree(before.companyId);
    }
    if (!(await adminUsers.setActive(EMPLOYEE, req.user, req.params.id, Boolean(isActive)))) {
      return res.status(404).json(NOT_FOUND);
    }
    await changeAudit.person(req, "status", req.params.id, before);
    return res.json({
      success: true,
      message: isActive ? "Employee activated." : "Employee deactivated.",
    });
  } catch (err) {
    const known = uniqueness.knownError(err);
    if (known) {
      return res.status(known.status).json({
        success: false, message: known.message, errorCode: known.errorCode,
      });
    }
    logger.error({ err }, "employees toggleStatus error");
    return res.status(500).json(DB_ERROR);
  }
}

// DELETE /api/v1/employees/:id (soft delete)
async function remove(req, res) {
  if (Number(req.params.id) === Number(req.user.id)) {
    return res.status(403).json({ success: false, message: "You cannot delete your own account." });
  }
  try {
    const before = await changeAudit.personBefore(req.params.id);
    if (!(await adminUsers.softDelete(EMPLOYEE, req.user, req.params.id))) {
      return res.status(404).json(NOT_FOUND);
    }
    await changeAudit.person(req, "deleted", req.params.id, before);
    return res.json({ success: true, message: "Employee deleted." });
  } catch (err) {
    logger.error({ err }, "employees remove error");
    return res.status(500).json(DB_ERROR);
  }
}

// GET /api/v1/employees/managers-list  (for dropdown)
async function getManagersList(req, res) {
  try {
    return res.json({ success: true, data: await adminUsers.listManagerOptions(req.user) });
  } catch (err) {
    logger.error({ err }, "getManagersList error");
    return res.status(500).json(DB_ERROR);
  }
}

module.exports = {
  getAll, getById, create, update, toggleStatus, remove, getManagersList,
};
