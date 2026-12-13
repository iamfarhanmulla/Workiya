const db = require("../config/db");
const companySetupRepository = require("../repositories/companySetup.repository");
const designationRepository = require("../repositories/designation.repository");
const clientTypeRepository = require("../repositories/clientType.repository");
const customFieldRepository = require("../repositories/customField.repository");
const terminologyRepository = require("../repositories/terminology.repository");
const territoryRepository = require("../repositories/territory.repository");
const { audit } = require("./settings.service");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { INDUSTRY_TEMPLATES } = require("../constants/industryTemplates");

const ENTITY = "CompanySetup";

function toFeatures(row) {
  return {
    territory: Boolean(row.feature_territory),
    teamLevels: Boolean(row.feature_team_levels),
    categories: Boolean(row.feature_categories),
  };
}

function toSetupDto(row) {
  return { industry: row.industry ?? null, features: toFeatures(row) };
}

// What each industry sets up, for the picker's preview.
function industryChoices() {
  return Object.entries(INDUSTRY_TEMPLATES).map(([code, t]) => ({
    code,
    label: t.label,
    description: t.description,
    icon: t.icon,
    features: t.features,
    terms: t.terms,
    designations: t.designations.map(([name]) => name),
    clientTypes: t.clientTypes.map((type) => ({
      singular: type.singular,
      plural: type.plural,
      categories: type.categories.map(([name, visits]) => ({ name, visitsPerMonth: visits })),
      fields: t.fields.filter((f) => f.types.includes(type.code)).map((f) => f.label),
    })),
  }));
}

async function loadSetup(companyId, tx = db) {
  const row = await companySetupRepository.find(companyId, tx);
  if (!row) {
    throw new AppError(404, ERROR_CODES.NOT_FOUND, "Company not found.");
  }
  return row;
}

// { industry, features } of a company; used by other services to switch behaviour.
async function getFeatures(companyId, tx = db) {
  return toFeatures(await loadSetup(companyId, tx));
}

async function getSetup(companyId) {
  return { ...toSetupDto(await loadSetup(companyId)), industries: industryChoices() };
}

const lower = (value) => value.trim().toLowerCase();

async function addDesignations(tx, ctx, template) {
  const have = new Set((await designationRepository.list(ctx.companyId, tx))
    .map((d) => lower(d.name)));
  const missing = template.designations.filter(([name]) => !have.has(lower(name)));
  // eslint-disable-next-line no-restricted-syntax -- inserted in order: level = position
  for (const [name, accessRole] of missing) {
    // eslint-disable-next-line no-await-in-loop -- sequential on purpose (one transaction)
    await designationRepository.insert(ctx.companyId, { name, accessRole }, ctx.userId, tx);
  }
  return missing.length;
}

// Adds missing client types and their categories; returns { idByCode, created }.
async function addClientTypes(tx, ctx, template) {
  const existing = await clientTypeRepository.listTypes(ctx.companyId, tx);
  const idByCode = Object.fromEntries(existing.map((t) => [t.code, t.id]));
  const categories = await clientTypeRepository.listCategories(ctx.companyId, tx);
  let created = 0;
  // eslint-disable-next-line no-restricted-syntax -- sort order follows the template
  for (const type of template.clientTypes) {
    if (!idByCode[type.code]) {
      // eslint-disable-next-line no-await-in-loop -- sequential on purpose (one transaction)
      idByCode[type.code] = await clientTypeRepository.insertType(
        ctx.companyId,
        type,
        ctx.userId,
        tx,
      );
      created += 1;
    }
    const typeId = idByCode[type.code];
    const have = new Set(categories.filter((c) => c.client_type_id === typeId)
      .map((c) => lower(c.name)));
    // eslint-disable-next-line no-restricted-syntax -- sort order follows the template
    for (const [name, visitsPerMonth, color] of type.categories) {
      if (!have.has(lower(name))) {
        // eslint-disable-next-line no-await-in-loop -- sequential on purpose (one transaction)
        await clientTypeRepository.insertCategory(ctx.companyId, typeId, {
          name, visitsPerMonth, color,
        }, ctx.userId, tx);
      }
    }
  }
  return { idByCode, created };
}

async function addFields(tx, ctx, template, idByCode) {
  const have = new Set((await customFieldRepository.list(
    ctx.companyId,
    { entityType: "ACCOUNT", includeInactive: true },
    tx,
  )).map((f) => f.field_key));
  const missing = template.fields.filter((f) => !have.has(f.key));
  // eslint-disable-next-line no-restricted-syntax -- sort order follows the template
  for (const [index, f] of missing.entries()) {
    // eslint-disable-next-line no-await-in-loop -- sequential on purpose (one transaction)
    await customFieldRepository.insert(ctx.companyId, {
      entityType: "ACCOUNT",
      fieldKey: f.key,
      label: f.label,
      dataType: f.type,
      isRequired: Boolean(f.required),
      options: f.options ?? null,
      sortOrder: (index + 1) * 10,
      isActive: true,
      clientTypeIds: f.types.map((code) => idByCode[code]).filter(Boolean),
    }, ctx.userId, tx);
  }
  return missing.length;
}

// Applies an industry template: adds what is missing (never deletes), sets the labels and the
// features (the request's features win over the template's). Existing clients without a type
// get the first type, so they show up under it.
async function applyIndustry(ctx, { industry, features }) {
  const template = INDUSTRY_TEMPLATES[industry];
  const before = toSetupDto(await loadSetup(ctx.companyId));
  const summary = await db.withTransaction(async (tx) => {
    const designations = await addDesignations(tx, ctx, template);
    const { idByCode, created } = await addClientTypes(tx, ctx, template);
    const fields = await addFields(tx, ctx, template, idByCode);
    await terminologyRepository.upsertLabels(ctx.companyId, template.terms, ctx.userId, tx);
    const firstType = template.clientTypes[0];
    const typedClients = firstType
      ? await companySetupRepository.typeUntypedAccounts(
        ctx.companyId,
        idByCode[firstType.code],
        ctx.userId,
        tx,
      )
      : 0;
    const row = await companySetupRepository.save(ctx.companyId, {
      industry, features: { ...template.features, ...features },
    }, ctx.userId, tx);
    if (row.feature_territory) {
      await territoryRepository.syncAreaAssignments(ctx.companyId, {}, ctx.userId, tx);
    }
    return {
      setup: toSetupDto(row),
      added: {
        designations, clientTypes: created, fields, typedClients,
      },
    };
  });
  await audit(ctx, AUDIT_EVENTS.COMPANY_SETUP_APPLIED, ENTITY, ctx.companyId, before, summary);
  return summary;
}

// Saves features inside the caller's transaction without an audit entry (the caller writes
// one). wasTerritory: whether territory was on before. Returns the saved row.
async function writeFeatures(ctx, features, wasTerritory, tx) {
  const saved = await companySetupRepository.save(ctx.companyId, { features }, ctx.userId, tx);
  // Switching territory on gives every area's people the clients in their areas.
  if (saved.feature_territory && !wasTerritory) {
    await territoryRepository.syncAreaAssignments(ctx.companyId, {}, ctx.userId, tx);
  }
  return saved;
}

async function saveFeatures(ctx, features) {
  const before = toSetupDto(await loadSetup(ctx.companyId));
  const row = await db.withTransaction(
    (tx) => writeFeatures(ctx, features, before.features.territory, tx),
  );
  const after = toSetupDto(row);
  await audit(ctx, AUDIT_EVENTS.COMPANY_FEATURES_CHANGED, ENTITY, ctx.companyId, before, after);
  return after;
}

module.exports = {
  getSetup, getFeatures, applyIndustry, saveFeatures, writeFeatures, industryChoices,
};
