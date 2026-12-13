const db = require("../config/db");
const teamRepository = require("../repositories/team.repository");
const territoryRepository = require("../repositories/territory.repository");
const designationRepository = require("../repositories/designation.repository");
const { getFeatures } = require("./companySetup.service");
const { audit } = require("./settings.service");
const AppError = require("../utils/AppError");
const { ROLES } = require("../constants/roles");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");

const invalid = (message) => new AppError(400, ERROR_CODES.VALIDATION_FAILED, message);
const ACCESS_OF_KIND = Object.freeze({ employee: "EMPLOYEE", manager: "MANAGER" });

async function checkDesignation(companyId, kind, designationId) {
  if (!designationId) {
    return null;
  }
  const designation = await designationRepository.findById(companyId, designationId);
  if (!designation) {
    throw invalid("Choose one of your company's designations.");
  }
  if (designation.access_role !== ACCESS_OF_KIND[kind]) {
    const what = designation.access_role === "MANAGER" ? "a manager" : "an employee";
    throw invalid(`${designation.name} is ${what} designation.`);
  }
  return designation;
}

async function checkKnown(companyId, table, ids, message) {
  const unique = [...new Set(ids)];
  if (unique.length > 0 && await teamRepository.countKnown(companyId, table, unique)
    !== unique.length) {
    throw invalid(message);
  }
}

// Who someone of each kind may report to: an employee to a manager; a manager to a company
// admin or a higher manager.
const BOSS_ROLES = Object.freeze({
  employee: [ROLES.MANAGER],
  manager: [ROLES.ADMIN, ROLES.MANAGER],
});

// The boss must be active, in the company, of an allowed role, not the person, not below
// them, and higher up when both have designations.
async function checkManager(companyId, kind, personId, managerId, designation) {
  if (!managerId) {
    return;
  }
  if (personId && Number(managerId) === Number(personId)) {
    throw invalid("Someone cannot report to themselves.");
  }
  const [manager] = await teamRepository.peopleBasics(companyId, [Number(managerId)]);
  if (!manager || !BOSS_ROLES[kind].includes(manager.role_code) || !manager.is_active) {
    throw invalid(kind === "manager"
      ? "Choose an active company admin or manager of this company for \"Reports to\"."
      : "Choose an active manager of this company for \"Reports to\".");
  }
  if (manager.role_code === ROLES.ADMIN) {
    return;
  }
  if (kind === "manager" && personId
    && await teamRepository.isBelow(companyId, Number(personId), Number(managerId))) {
    throw invalid(`${manager.name} already reports to this person, so this would make a loop.`);
  }
  if (designation && manager.designation_level !== null
    && manager.designation_level !== undefined
    && manager.designation_level >= designation.level) {
    throw invalid(`A ${designation.name} can only report to someone higher up than `
      + `${manager.designation_name}.`);
  }
}

// placement: { managerId, designationId, branchId, areaIds } from a person form. Throws a
// 400 AppError with a message for the form when something does not fit.
async function checkPlacement(companyId, kind, personId, placement) {
  const designation = await checkDesignation(companyId, kind, placement.designationId);
  if (placement.branchId) {
    await checkKnown(companyId, "branches", [Number(placement.branchId)], "Choose a valid HQ.");
  }
  if (Array.isArray(placement.areaIds)) {
    await checkKnown(companyId, "areas", placement.areaIds.map(Number), "Choose valid areas.");
  }
  await checkManager(companyId, kind, personId, placement.managerId, designation);
}

// Sets the areas a person covers; with territory on, the clients of every area they left
// or joined follow.
async function saveAreas(ctx, personId, areaIds) {
  if (!Array.isArray(areaIds)) {
    return null;
  }
  const { territory } = await getFeatures(ctx.companyId);
  const ids = [...new Set(areaIds.map(Number))];
  return db.withTransaction(async (tx) => {
    const { rows } = await tx.query(
      `SELECT area_id FROM area_assignments
       WHERE company_id = @companyId AND user_id = @personId AND NOT is_deleted`,
      { companyId: ctx.companyId, personId: Number(personId) },
    );
    await teamRepository.setUserAreas(ctx.companyId, Number(personId), ids, ctx.userId, tx);
    if (!territory) {
      return { added: 0, removed: 0 };
    }
    const touched = [...new Set([...rows.map((r) => r.area_id), ...ids])];
    return territoryRepository.syncAreaAssignments(
      ctx.companyId,
      { areaIds: touched },
      ctx.userId,
      tx,
    );
  });
}

function toTeamDto(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    managerId: row.manager_id ?? null,
    isActive: Boolean(row.is_active),
    roleCode: row.role_code,
    designationId: row.designation_id ?? null,
    designationName: row.designation_name ?? null,
    designationLevel: row.designation_level ?? null,
    branchId: row.branch_id ?? null,
    branchName: row.branch_name ?? null,
    areaCount: row.area_count ?? 0,
    clientCount: row.client_count ?? 0,
  };
}

// The company's people with their "Reports to". teamManagerId: a MANAGER sees only themselves
// and their team.
async function tree(companyId, teamManagerId = null) {
  const rows = await teamRepository.listTeam(companyId);
  if (!teamManagerId) return rows.map(toTeamDto);
  const team = new Set([teamManagerId, ...await teamRepository.teamOf(companyId, teamManagerId)]);
  return rows.filter((row) => team.has(row.id)).map(toTeamDto);
}

async function takeOver(ctx, { fromUserId, toUserId }) {
  if (fromUserId === toUserId) {
    throw invalid("Choose two different people.");
  }
  const people = await teamRepository.peopleBasics(ctx.companyId, [fromUserId, toUserId]);
  const from = people.find((p) => p.id === fromUserId);
  const to = people.find((p) => p.id === toUserId);
  const fieldRoles = [ROLES.MANAGER, ROLES.EMPLOYEE];
  if (!from || !to || !fieldRoles.includes(from.role_code) || !fieldRoles.includes(to.role_code)) {
    throw invalid("Choose a manager or employee of this company on both sides.");
  }
  if (!to.is_active) {
    throw invalid(`${to.name} is inactive. Activate them first.`);
  }
  const { territory } = await getFeatures(ctx.companyId);
  const moved = await db.withTransaction(async (tx) => {
    const counts = await teamRepository.takeOver(
      ctx.companyId,
      fromUserId,
      toUserId,
      ctx.userId,
      tx,
      // Only a manager can have people reporting to them; an employee taking over leaves the
      // leaving person's reports for the admin to place.
      { moveReports: to.role_code === ROLES.MANAGER },
    );
    if (territory) {
      await territoryRepository.syncAreaAssignments(ctx.companyId, {}, ctx.userId, tx);
    }
    return counts;
  });
  await audit(ctx, AUDIT_EVENTS.TEAM_TAKEN_OVER, "User", toUserId, { fromUserId }, moved);
  return moved;
}

// The people someone may report to. role: "EMPLOYEE" or "MANAGER"; personId: the person being
// edited (left out, with everyone below them). A manager sees higher managers only when the
// company uses team levels.
async function reportsToOptions(companyId, role, personId) {
  const kind = role === ROLES.MANAGER ? "manager" : "employee";
  let roles = BOSS_ROLES[kind];
  if (kind === "manager" && !(await getFeatures(companyId)).teamLevels) {
    roles = [ROLES.ADMIN];
  }
  const rows = await teamRepository.reportsToCandidates(companyId, roles);
  const below = personId && kind === "manager"
    ? new Set((await teamRepository.teamOf(companyId, Number(personId))))
    : new Set();
  return rows
    .filter((r) => r.id !== Number(personId) && !below.has(r.id))
    .map((r) => ({
      id: r.id, name: r.name, roleCode: r.role_code, designationName: r.designation_name ?? null,
    }));
}

module.exports = {
  checkPlacement, saveAreas, tree, takeOver, reportsToOptions,
};
