const { ROLES } = require("../constants/roles");
const adminUsers = require("../repositories/adminUser.repository");
const companies = require("../repositories/company.repository");
const passwordService = require("../services/password.service");
const passwordReset = require("../services/passwordReset.service");
const { toId, isSuperAdmin, resolveCompanyId } = require("../services/tenantScope");
const logger = require("../utils/logger");
const changeAudit = require("../services/changeAudit");
const seatLimit = require("../services/seatLimit.service");
const companyMove = require("../services/companyMove.service");
const uniqueness = require("../services/userUniqueness");
const accountCompany = require("../services/accountCompany");
const placement = require("./placement");

const { USER } = adminUsers.KINDS;
const ASSIGN_FORBIDDEN = {
  success: false,
  message: "You are not allowed to assign this role or company.",
};
const NOT_FOUND = { success: false, message: "User not found." };
const DB_ERROR = { success: false, message: "Database error." };
const FIRST_NAME_REQUIRED = { success: false, message: "First name is required." };
const PASSWORD_RULE = `Password must be at least ${passwordService.MIN_PASSWORD_LENGTH} `
  + "characters.";

// The code of the role the form picked; null when it picked none.
async function pickedRoleCode(roleId) {
  return toId(roleId) === null ? null : adminUsers.roleCodeOf(roleId);
}

// Only SUPER_ADMIN may grant the SUPER_ADMIN role.
function canAssignRole(user, roleCode) {
  return isSuperAdmin(user) || roleCode !== ROLES.SUPER_ADMIN;
}

// GET /api/v1/users
async function getAll(req, res) {
  try {
    return res.json({ success: true, data: await adminUsers.list(USER, req.user) });
  } catch (err) {
    logger.error({ err }, "getAll users error");
    return res.status(500).json(DB_ERROR);
  }
}

// GET /api/v1/users/:id
async function getById(req, res) {
  try {
    const row = await adminUsers.findById(USER, req.user, req.params.id);
    if (!row) return res.status(404).json(NOT_FOUND);
    return res.json({ success: true, data: row });
  } catch (err) {
    logger.error({ err }, "getById user error");
    return res.status(500).json(DB_ERROR);
  }
}

// A save that failed: a known refusal (plan limit, a username or email already used in the
// company ...) answers with its own message; anything else is logged as a database error.
function saveFailed(res, err, what) {
  const known = uniqueness.knownError(err);
  if (known) {
    return res.status(known.status).json({
      success: false, message: known.message, errorCode: known.errorCode,
    });
  }
  logger.error({ err }, what);
  return res.status(500).json(DB_ERROR);
}

// The username saved for a new account: the one typed, else the email (adminUser.insert).
const usernameFor = (body) => String(body.username ?? "").trim() || body.email;

// New passwords are stored as Argon2id.
async function insertUser(body, companyId, actor, managerId) {
  const hashed = await passwordService.hashPassword(body.password);
  return adminUsers.insert({
    ...hashed,
    mustChangePassword: true,
    companyId,
    roleId: body.roleId,
    managerId,
    username: body.username,
    email: body.email,
    firstName: body.firstName,
    middleName: body.middleName,
    lastName: body.lastName,
    displayName: body.displayName,
    phoneNumber: body.phoneNumber,
    createdBy: actor.id,
  });
}

// POST /api/v1/users
async function create(req, res) {
  const { email, password, roleId } = req.body;
  if (!email || !password || !roleId) {
    return res.status(400).json({
      success: false, message: "Email, password and roleId are required.",
    });
  }
  if (!String(req.body.firstName ?? "").trim()) return res.status(400).json(FIRST_NAME_REQUIRED);
  if (!passwordService.isAcceptablePassword(password)) {
    return res.status(400).json({ success: false, message: PASSWORD_RULE });
  }
  const company = resolveCompanyId(req.user, req.body.companyId);
  if (!company.allowed) return res.status(403).json(ASSIGN_FORBIDDEN);

  try {
    const roleCode = await pickedRoleCode(roleId);
    if (!canAssignRole(req.user, roleCode)) return res.status(403).json(ASSIGN_FORBIDDEN);
    // A Super Admin account belongs to no company; every other account needs one.
    const companyId = accountCompany.forNewAccount(roleCode, company.companyId);
    await uniqueness.assertAvailable({ companyId, username: usernameFor(req.body), email });
    const boss = await placement.reportsToOrReject(res, {
      actor: req.user, personId: null, roleId, companyId, managerId: req.body.managerId,
    });
    if (!boss) return res;
    await seatLimit.assertSeatsFree(companyId);
    const id = await insertUser(req.body, companyId, req.user, boss.managerId);
    await changeAudit.person(req, "created", id);
    return res.status(201).json({ success: true, message: "User created.", id });
  } catch (err) {
    return saveFailed(res, err, "create user error");
  }
}

function updateValues(body, companyId) {
  return {
    companyId,
    roleId: toId(body.roleId),
    managerId: toId(body.managerId),
    username: body.username,
    email: body.email,
    firstName: body.firstName,
    middleName: body.middleName,
    lastName: body.lastName,
    displayName: body.displayName,
    phoneNumber: body.phoneNumber,
    isActive: body.isActive,
  };
}

// Moving someone into a company, or switching them back on, takes a place on its plan.
async function checkSeat(move, before, values, companyId) {
  if (move.moving || (before && !before.isActive && seatLimit.turnsOn(values.isActive))) {
    await seatLimit.assertSeatsFree(companyId ?? before?.companyId);
  }
}

// The company to save (null keeps the current one; a Super Admin stays without one), after
// checking that the username and email are free in the company the person ends up in.
async function companyForEdit(req, { id, before, newRole }) {
  const company = resolveCompanyId(req.user, req.body.companyId);
  const companyId = accountCompany.forEdit(before?.role ?? null, newRole, company.companyId);
  await uniqueness.assertAvailable({
    companyId: companyId ?? before?.companyId ?? null,
    username: String(req.body.username ?? "").trim() || before?.username,
    email: req.body.email,
    excludeUserId: Number(id),
  });
  return companyId;
}

// PUT /api/v1/users/:id
async function update(req, res) {
  const company = resolveCompanyId(req.user, req.body.companyId);
  if (!company.allowed) return res.status(403).json(ASSIGN_FORBIDDEN);
  const newPassword = passwordReset.readNewPassword(req.body);
  if (newPassword.error) {
    return res.status(400).json({ success: false, message: newPassword.error });
  }
  const { id } = req.params;
  try {
    if (!(await adminUsers.existsInScope(USER, req.user, id))) {
      return res.status(404).json(NOT_FOUND);
    }
    const newRole = await pickedRoleCode(req.body.roleId);
    if (!canAssignRole(req.user, newRole)) return res.status(403).json(ASSIGN_FORBIDDEN);
    const before = await changeAudit.personBefore(id);
    const companyId = await companyForEdit(req, { id, before, newRole });
    const move = await placement.checkMoveOrReject(res, id, companyId);
    if (!move) return res;
    const values = updateValues(req.body, companyId);
    if (move.moving) {
      // The old company's manager, designation and HQ do not exist in the new one.
      values.managerId = await companyMove.managerAfterMove(values.managerId, companyId);
      values.clearPlacement = true;
    }
    const boss = await placement.reportsToOrReject(res, {
      actor: req.user, personId: id, roleId: values.roleId, companyId, managerId: values.managerId,
    });
    if (!boss) return res;
    values.managerId = boss.managerId;
    await checkSeat(move, before, values, companyId);
    if (!(await adminUsers.update(USER, req.user, id, values))) {
      return res.status(404).json(NOT_FOUND);
    }
    await changeAudit.person(req, "updated", id, before);
    if (newPassword.password) {
      const personCompanyId = companyId ?? before?.companyId;
      await passwordReset.resetPassword(req.user, id, newPassword.password, req, personCompanyId);
    }
    const message = passwordReset.updatedMessage("User", Boolean(newPassword.password));
    return res.json({ success: true, message });
  } catch (err) {
    return saveFailed(res, err, "update user error");
  }
}

// DELETE /api/v1/users/:id  (soft delete)
async function remove(req, res) {
  if (Number(req.params.id) === Number(req.user.id)) {
    return res.status(403).json({ success: false, message: "You cannot delete your own account." });
  }
  try {
    const before = await changeAudit.personBefore(req.params.id);
    if (!(await adminUsers.softDelete(USER, req.user, req.params.id))) {
      return res.status(404).json(NOT_FOUND);
    }
    await changeAudit.person(req, "deleted", req.params.id, before);
    return res.json({ success: true, message: "User deleted." });
  } catch (err) {
    logger.error({ err }, "delete user error");
    return res.status(500).json(DB_ERROR);
  }
}

// GET /api/v1/users/roles
async function getRoles(req, res) {
  try {
    return res.json({ success: true, data: await adminUsers.listRoles() });
  } catch (err) {
    logger.error({ err }, "getRoles error");
    return res.status(500).json(DB_ERROR);
  }
}

// GET /api/v1/users/companies  (non-super-admins only see their own company)
async function getCompanies(req, res) {
  try {
    return res.json({ success: true, data: await companies.listOptions(req.user) });
  } catch (err) {
    logger.error({ err }, "getCompanies error");
    return res.status(500).json(DB_ERROR);
  }
}

module.exports = {
  getAll, getById, create, update, remove, getRoles, getCompanies,
};
