const db = require("../config/db");
const territoryRepository = require("../repositories/territory.repository");
const assignmentRepository = require("../repositories/accountAssignment.repository");
const { isUniqueViolation } = require("../repositories/sqlErrors");
const { getFeatures } = require("./companySetup.service");
const { audit } = require("./settings.service");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");

function toBranchDto(row) {
  return {
    id: row.id,
    name: row.name,
    state: row.state ?? null,
    isActive: Boolean(row.is_active),
    areaCount: row.area_count ?? 0,
    peopleCount: row.people_count ?? 0,
    clientCount: row.client_count ?? 0,
  };
}

function toAreaDto(row) {
  return {
    id: row.id,
    branchId: row.branch_id,
    branchName: row.branch_name,
    name: row.name,
    areaType: row.area_type,
    distanceKm: row.distance_km === null || row.distance_km === undefined
      ? null : Number(row.distance_km),
    isActive: Boolean(row.is_active),
    clientCount: row.client_count ?? 0,
    people: row.people ?? [],
  };
}

const conflict = (message) => new AppError(409, ERROR_CODES.CONFLICT, message);
const notFound = (what) => new AppError(404, ERROR_CODES.NOT_FOUND, `${what} not found.`);

async function withNameCheck(work, message) {
  try {
    return await work();
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw conflict(message);
    }
    throw err;
  }
}

async function summary(companyId) {
  const row = await territoryRepository.summary(companyId);
  return {
    branches: row.branches,
    areas: row.areas,
    areasByType: {
      LOCAL: 0, DAY_TRIP: 0, OVERNIGHT: 0, ...(row.by_type || {}),
    },
    areasWithoutPeople: row.areas_without_people,
    clients: row.clients,
    clientsPlaced: row.clients_placed,
  };
}

async function listBranches(companyId) {
  return (await territoryRepository.listBranches(companyId)).map(toBranchDto);
}

async function loadBranch(companyId, id) {
  const row = await territoryRepository.findBranch(companyId, id);
  if (!row) {
    throw notFound("HQ");
  }
  return toBranchDto(row);
}

async function createBranch(ctx, body) {
  const id = await withNameCheck(
    () => territoryRepository.insertBranch(ctx.companyId, body, ctx.userId),
    `"${body.name}" already exists.`,
  );
  const dto = await loadBranch(ctx.companyId, id);
  await audit(ctx, AUDIT_EVENTS.BRANCH_CREATED, "Branch", id, null, dto);
  return dto;
}

async function updateBranch(ctx, id, body) {
  const before = await loadBranch(ctx.companyId, id);
  await withNameCheck(
    () => territoryRepository.updateBranch(ctx.companyId, id, body, ctx.userId),
    `"${body.name}" already exists.`,
  );
  const after = await loadBranch(ctx.companyId, id);
  await audit(ctx, AUDIT_EVENTS.BRANCH_UPDATED, "Branch", id, before, after);
  return after;
}

async function removeBranch(ctx, id) {
  const before = await loadBranch(ctx.companyId, id);
  if (before.areaCount > 0 || before.peopleCount > 0) {
    throw conflict("Move or delete its areas and people first.");
  }
  await territoryRepository.softDeleteBranch(ctx.companyId, id, ctx.userId);
  await audit(ctx, AUDIT_EVENTS.BRANCH_DELETED, "Branch", id, before, null);
}

async function listAreas(companyId, filters) {
  return (await territoryRepository.listAreas(companyId, filters)).map(toAreaDto);
}

async function loadArea(companyId, id, tx = db) {
  const row = await territoryRepository.findArea(companyId, id, tx);
  if (!row) {
    throw notFound("Area");
  }
  return toAreaDto(row);
}

// The branch must be the company's; the people must be its active managers or employees.
async function checkAreaInput(companyId, body) {
  if (body.branchId !== undefined) {
    await loadBranch(companyId, body.branchId);
  }
  const userIds = body.userIds || [];
  const allowed = await assignmentRepository.findAssignableUserIds(companyId, userIds);
  if (allowed.length !== new Set(userIds).size) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_FAILED,
      "Choose active managers or employees of this company.",
    );
  }
}

// Saves an area and, when userIds is given, its people; with territory on, the clients in
// the area follow (their AREA assignments are brought in line).
async function saveArea(ctx, id, body) {
  const { territory } = await getFeatures(ctx.companyId);
  return withNameCheck(() => db.withTransaction(async (tx) => {
    let areaId = id;
    if (areaId) {
      await territoryRepository.updateArea(ctx.companyId, areaId, body, ctx.userId, tx);
    } else {
      areaId = await territoryRepository.insertArea(ctx.companyId, body, ctx.userId, tx);
    }
    if (body.userIds) {
      const people = [...new Set(body.userIds)];
      await territoryRepository.setAreaPeople(ctx.companyId, areaId, people, ctx.userId, tx);
    }
    const sync = territory
      ? await territoryRepository.syncAreaAssignments(
        ctx.companyId,
        { areaIds: [areaId] },
        ctx.userId,
        tx,
      )
      : { added: 0, removed: 0 };
    return { area: await loadArea(ctx.companyId, areaId, tx), sync };
  }), `An area named "${body.name}" already exists in this HQ.`);
}

async function createArea(ctx, body) {
  await checkAreaInput(ctx.companyId, body);
  const result = await saveArea(ctx, null, body);
  await audit(ctx, AUDIT_EVENTS.AREA_CREATED, "Area", result.area.id, null, result);
  return result;
}

async function updateArea(ctx, id, body) {
  const before = await loadArea(ctx.companyId, id);
  await checkAreaInput(ctx.companyId, body);
  const result = await saveArea(ctx, id, body);
  await audit(ctx, AUDIT_EVENTS.AREA_UPDATED, "Area", id, before, result);
  return result;
}

async function removeArea(ctx, id) {
  const before = await loadArea(ctx.companyId, id);
  if (before.clientCount > 0) {
    throw conflict(`${before.clientCount} clients are in this area. Move them first.`);
  }
  await db.withTransaction((tx) => territoryRepository.softDeleteArea(
    ctx.companyId,
    id,
    ctx.userId,
    tx,
  ));
  await audit(ctx, AUDIT_EVENTS.AREA_DELETED, "Area", id, before, null);
}

// Whole-company sync, e.g. right after the territory feature is switched on.
async function syncAll(companyId, userId, tx = db) {
  return territoryRepository.syncAreaAssignments(companyId, {}, userId, tx);
}

module.exports = {
  summary,
  listBranches,
  createBranch,
  updateBranch,
  removeBranch,
  listAreas,
  createArea,
  updateArea,
  removeArea,
  syncAll,
  toAreaDto,
};
