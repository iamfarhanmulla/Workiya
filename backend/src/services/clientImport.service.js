// Importing doctors / chemists / stockists (any client types) from a spreadsheet. The browser
// reads the file, matches names to ids and shows problems; the server checks every row again
// and saves batches of up to IMPORT_BATCH rows in one statement each.
const db = require("../config/db");
const clientImportRepository = require("../repositories/clientImport.repository");
const clientTypeRepository = require("../repositories/clientType.repository");
const territoryRepository = require("../repositories/territory.repository");
const customFieldRepository = require("../repositories/customField.repository");
const { checkValues } = require("./customFields.service");
const { getFeatures } = require("./companySetup.service");
const { audit } = require("./settings.service");
const { isUniqueViolation } = require("../repositories/sqlErrors");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { ERROR_CODES } = require("../constants/errorCodes");
const AppError = require("../utils/AppError");

const IMPORT_BATCH = 500;
const MAX_NEW_AREAS = 500;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const lower = (value) => String(value ?? "").trim().toLowerCase();
const keyOf = (row) => `${row.clientTypeId ?? ""}|${lower(row.name)}|${row.areaId ?? ""}`;

// Reference data for checking a batch, loaded once.
async function loadReference(companyId) {
  const [types, categories, areas, fields] = await Promise.all([
    clientTypeRepository.listTypes(companyId),
    clientTypeRepository.listCategories(companyId),
    territoryRepository.listAreas(companyId),
    customFieldRepository.list(companyId, { entityType: "ACCOUNT" }),
  ]);
  return {
    typeIds: new Set(types.map((t) => t.id)),
    categoryType: new Map(categories.map((c) => [c.id, c.client_type_id])),
    areaIds: new Set(areas.map((a) => a.id)),
    fields,
  };
}

// The reason a row cannot be saved, or null.
function problemOf(row, ref) {
  if (!row.name || !String(row.name).trim()) return "Name is missing.";
  if (row.clientTypeId && !ref.typeIds.has(row.clientTypeId)) return "Unknown client type.";
  if (row.categoryId && ref.categoryType.get(row.categoryId) !== row.clientTypeId) {
    return "Category does not belong to this client type.";
  }
  if (row.areaId && !ref.areaIds.has(row.areaId)) return "Unknown area.";
  if (row.email && !EMAIL.test(row.email)) return "Email is not valid.";
  return null;
}

function toRecord(row, extraFields) {
  return {
    name: String(row.name).trim().slice(0, 200),
    phone_number: row.phoneNumber || null,
    email: row.email || null,
    address: row.address || null,
    city: row.city || null,
    state: row.state || null,
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    notes: row.notes || null,
    extra_fields: Object.keys(extraFields).length > 0 ? extraFields : null,
    client_type_id: row.clientTypeId ?? null,
    category_id: row.categoryId ?? null,
    area_id: row.areaId ?? null,
  };
}

// rows: [{ row, clientTypeId, name, categoryId, areaId, phoneNumber, ..., extraFields }].
// Returns { imported, skipped: [{ row, problem }] }.
async function importBatch(ctx, rows) {
  const ref = await loadReference(ctx.companyId);
  const existing = await clientImportRepository.existingKeys(
    ctx.companyId,
    [...new Set(rows.map((r) => lower(r.name)).filter(Boolean))],
  );
  const skipped = [];
  const records = [];
  rows.forEach((row) => {
    const problem = problemOf(row, ref);
    const checked = problem ? null : checkValues(ref.fields, row.extraFields ?? {}, {
      clientTypeId: row.clientTypeId ?? null,
    });
    const reason = problem || (checked.ok ? null : checked.message)
      || (existing.has(keyOf(row)) ? "Already in WorKiya." : null);
    if (reason) {
      skipped.push({ row: row.row, problem: reason });
      return;
    }
    existing.add(keyOf(row));
    records.push(toRecord(row, checked.value));
  });
  const { territory } = await getFeatures(ctx.companyId);
  const ids = await db.withTransaction(async (tx) => {
    const newIds = await clientImportRepository.insertMany(ctx.companyId, records, ctx.userId, tx);
    if (territory && newIds.length > 0) {
      await territoryRepository.syncAreaAssignments(
        ctx.companyId,
        { accountIds: newIds },
        ctx.userId,
        tx,
      );
    }
    return newIds;
  });
  await audit(ctx, AUDIT_EVENTS.CLIENTS_IMPORTED, "Account", ctx.companyId, null, {
    imported: ids.length, skipped: skipped.length,
  });
  return { imported: ids.length, skipped };
}

// Creates the HQs and areas a file names that do not exist yet. areas: [{ name, branchName }].
// Returns every requested area with its id: [{ name, branchName, id }].
async function createAreas(ctx, areas) {
  const result = await db.withTransaction(async (tx) => {
    const branches = new Map((await territoryRepository.listBranches(ctx.companyId, tx))
      .map((b) => [lower(b.name), b.id]));
    const known = new Map((await territoryRepository.listAreas(ctx.companyId, {}, tx))
      .map((a) => [`${a.branch_id}|${lower(a.name)}`, a.id]));
    const out = [];
    // eslint-disable-next-line no-restricted-syntax -- one transaction, in order
    for (const area of areas) {
      let branchId = branches.get(lower(area.branchName));
      if (!branchId) {
        // eslint-disable-next-line no-await-in-loop -- sequential on purpose
        branchId = await territoryRepository.insertBranch(ctx.companyId, {
          name: area.branchName.trim(),
        }, ctx.userId, tx);
        branches.set(lower(area.branchName), branchId);
      }
      const key = `${branchId}|${lower(area.name)}`;
      let id = known.get(key);
      if (!id) {
        // eslint-disable-next-line no-await-in-loop -- sequential on purpose
        id = await territoryRepository.insertArea(ctx.companyId, {
          branchId, name: area.name.trim(), areaType: "LOCAL",
        }, ctx.userId, tx);
        known.set(key, id);
      }
      out.push({ name: area.name, branchName: area.branchName, id });
    }
    return out;
  }).catch((err) => {
    if (isUniqueViolation(err)) {
      // Two names in the file that differ only in spaces or case.
      throw new AppError(409, ERROR_CODES.CONFLICT, "The file names the same area twice.");
    }
    throw err;
  });
  await audit(ctx, AUDIT_EVENTS.AREA_CREATED, "Area", ctx.companyId, null, {
    imported: result.length,
  });
  return result;
}

module.exports = {
  IMPORT_BATCH, MAX_NEW_AREAS, importBatch, createAreas, problemOf,
};
