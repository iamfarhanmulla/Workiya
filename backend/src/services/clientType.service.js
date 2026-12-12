const clientTypeRepository = require("../repositories/clientType.repository");
const { isUniqueViolation } = require("../repositories/sqlErrors");
const { audit } = require("./settings.service");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");

const TYPE_ENTITY = "ClientType";
const CATEGORY_ENTITY = "ClientCategory";

function toCategoryDto(row) {
  return {
    id: row.id,
    clientTypeId: row.client_type_id,
    name: row.name,
    visitsPerMonth: row.visits_per_month ?? null,
    color: row.color ?? null,
    clientCount: row.client_count ?? 0,
  };
}

function toTypeDto(row, categories = []) {
  return {
    id: row.id,
    code: row.code,
    singular: row.singular,
    plural: row.plural,
    icon: row.icon ?? null,
    clientCount: row.client_count ?? 0,
    categories: categories.filter((c) => c.client_type_id === row.id).map(toCategoryDto),
  };
}

// "Medical store" -> "MEDICAL_STORE"; the code never changes after creation.
function codeOf(singular) {
  const code = singular.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase()
    .slice(0, 30);
  return code || "TYPE";
}

function notFound(what) {
  return new AppError(404, ERROR_CODES.NOT_FOUND, `${what} not found.`);
}

async function withNameCheck(work, name) {
  try {
    return await work();
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AppError(409, ERROR_CODES.CONFLICT, `"${name}" already exists.`);
    }
    throw err;
  }
}

async function list(companyId) {
  const [types, categories] = await Promise.all([
    clientTypeRepository.listTypes(companyId),
    clientTypeRepository.listCategories(companyId),
  ]);
  return types.map((t) => toTypeDto(t, categories));
}

async function loadType(companyId, id) {
  const row = await clientTypeRepository.findType(companyId, id);
  if (!row) {
    throw notFound("Client type");
  }
  return toTypeDto(row);
}

async function loadCategory(companyId, id) {
  const row = await clientTypeRepository.findCategory(companyId, id);
  if (!row) {
    throw notFound("Category");
  }
  return toCategoryDto(row);
}

async function createType(ctx, body) {
  const type = { ...body, code: codeOf(body.singular) };
  const id = await withNameCheck(
    () => clientTypeRepository.insertType(ctx.companyId, type, ctx.userId),
    body.singular,
  );
  const dto = await loadType(ctx.companyId, id);
  await audit(ctx, AUDIT_EVENTS.CLIENT_TYPE_CREATED, TYPE_ENTITY, id, null, dto);
  return dto;
}

async function updateType(ctx, id, body) {
  const before = await loadType(ctx.companyId, id);
  await withNameCheck(
    () => clientTypeRepository.updateType(ctx.companyId, id, body, ctx.userId),
    body.singular,
  );
  const after = await loadType(ctx.companyId, id);
  await audit(ctx, AUDIT_EVENTS.CLIENT_TYPE_UPDATED, TYPE_ENTITY, id, before, after);
  return after;
}

async function removeType(ctx, id) {
  const before = await loadType(ctx.companyId, id);
  if (before.clientCount > 0) {
    throw new AppError(
      409,
      ERROR_CODES.CONFLICT,
      `${before.clientCount} clients are of this type. Move or delete them first.`,
    );
  }
  await clientTypeRepository.softDeleteType(ctx.companyId, id, ctx.userId);
  await audit(ctx, AUDIT_EVENTS.CLIENT_TYPE_DELETED, TYPE_ENTITY, id, before, null);
}

async function createCategory(ctx, clientTypeId, body) {
  await loadType(ctx.companyId, clientTypeId);
  const id = await withNameCheck(
    () => clientTypeRepository.insertCategory(ctx.companyId, clientTypeId, body, ctx.userId),
    body.name,
  );
  const dto = await loadCategory(ctx.companyId, id);
  await audit(ctx, AUDIT_EVENTS.CLIENT_CATEGORY_CREATED, CATEGORY_ENTITY, id, null, dto);
  return dto;
}

async function updateCategory(ctx, id, body) {
  const before = await loadCategory(ctx.companyId, id);
  await withNameCheck(
    () => clientTypeRepository.updateCategory(ctx.companyId, id, body, ctx.userId),
    body.name,
  );
  const after = await loadCategory(ctx.companyId, id);
  await audit(ctx, AUDIT_EVENTS.CLIENT_CATEGORY_UPDATED, CATEGORY_ENTITY, id, before, after);
  return after;
}

async function removeCategory(ctx, id) {
  const before = await loadCategory(ctx.companyId, id);
  if (before.clientCount > 0) {
    throw new AppError(
      409,
      ERROR_CODES.CONFLICT,
      `${before.clientCount} clients are in this category. Move them first.`,
    );
  }
  await clientTypeRepository.softDeleteCategory(ctx.companyId, id, ctx.userId);
  await audit(ctx, AUDIT_EVENTS.CLIENT_CATEGORY_DELETED, CATEGORY_ENTITY, id, before, null);
}

module.exports = {
  list,
  codeOf,
  createType,
  updateType,
  removeType,
  createCategory,
  updateCategory,
  removeCategory,
};
