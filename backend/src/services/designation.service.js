const designationRepository = require("../repositories/designation.repository");
const { isUniqueViolation } = require("../repositories/sqlErrors");
const { audit } = require("./settings.service");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");

const ENTITY = "Designation";

function toDto(row) {
  return {
    id: row.id,
    name: row.name,
    level: row.level,
    accessRole: row.access_role,
    peopleCount: row.people_count ?? 0,
  };
}

function notFound() {
  return new AppError(404, ERROR_CODES.NOT_FOUND, "Designation not found.");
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
  return (await designationRepository.list(companyId)).map(toDto);
}

async function load(companyId, id) {
  const row = await designationRepository.findById(companyId, id);
  if (!row) {
    throw notFound();
  }
  return toDto(row);
}

async function create(ctx, body) {
  const id = await withNameCheck(
    () => designationRepository.insert(ctx.companyId, body, ctx.userId),
    body.name,
  );
  const dto = await load(ctx.companyId, id);
  await audit(ctx, AUDIT_EVENTS.DESIGNATION_CREATED, ENTITY, id, null, dto);
  return dto;
}

// Changing the access of a designation people already hold would leave their roles
// inconsistent, so it is refused while anyone holds it.
async function update(ctx, id, body) {
  const before = await load(ctx.companyId, id);
  if (before.accessRole !== body.accessRole && before.peopleCount > 0) {
    throw new AppError(
      409,
      ERROR_CODES.CONFLICT,
      `${before.peopleCount} people have this designation, so its access cannot change.`,
    );
  }
  await withNameCheck(
    () => designationRepository.update(ctx.companyId, id, body, ctx.userId),
    body.name,
  );
  const after = await load(ctx.companyId, id);
  await audit(ctx, AUDIT_EVENTS.DESIGNATION_UPDATED, ENTITY, id, before, after);
  return after;
}

// ids: every designation of the company, top first.
async function reorder(ctx, ids) {
  const before = await list(ctx.companyId);
  const known = before.map((d) => d.id).sort((a, b) => a - b);
  const given = [...ids].sort((a, b) => a - b);
  if (known.length !== given.length || known.some((id, i) => id !== given[i])) {
    throw new AppError(
      400,
      ERROR_CODES.VALIDATION_FAILED,
      "Send every designation exactly once, in the new order.",
    );
  }
  await designationRepository.reorder(ctx.companyId, ids, ctx.userId);
  const after = await list(ctx.companyId);
  await audit(ctx, AUDIT_EVENTS.DESIGNATIONS_REORDERED, ENTITY, ctx.companyId, before, after);
  return after;
}

async function remove(ctx, id) {
  const before = await load(ctx.companyId, id);
  if (before.peopleCount > 0) {
    throw new AppError(
      409,
      ERROR_CODES.CONFLICT,
      `${before.peopleCount} people have this designation. Change theirs first.`,
    );
  }
  if (!(await designationRepository.softDelete(ctx.companyId, id, ctx.userId))) {
    throw notFound();
  }
  await audit(ctx, AUDIT_EVENTS.DESIGNATION_DELETED, ENTITY, id, before, null);
}

module.exports = {
  list, load, create, update, reorder, remove, toDto,
};
