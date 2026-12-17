const db = require("../config/db");
const dayRulesRepository = require("../repositories/dayRules.repository");
const dayTypesRepository = require("../repositories/dayTypes.repository");
const { isUniqueViolation } = require("../repositories/sqlErrors");
const { audit } = require("./settings.service");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { DEFAULT_RULES } = require("../constants/dayRules");

// Settings -> Daily reports & attendance: the company's rules, day types and travel modes.

function toRules(row) {
  if (!row) return { ...DEFAULT_RULES, weekOff: [...DEFAULT_RULES.weekOff] };
  return {
    weekOff: (row.week_off || []).map(Number),
    lateAfter: row.late_after,
    fullDayMinutes: row.full_day_minutes,
    halfDayMinutes: row.half_day_minutes,
    autoCloseAt: row.auto_close_at,
    sendWithinDays: row.send_within_days,
    editAfterSend: row.edit_after_send,
    finishYesterdayFirst: row.finish_yesterday_first,
    locationRequired: row.location_required,
    farVisitMeters: row.far_visit_meters,
    kmAuto: row.km_auto,
    reviewer: row.reviewer,
  };
}

function toDayType(row) {
  return {
    id: row.id,
    code: row.code ?? null,
    name: row.name,
    icon: row.icon ?? null,
    countsAs: row.counts_as,
    visitsExpected: Boolean(row.visits_expected),
    locationNeeded: Boolean(row.location_needed),
    shownToReps: Boolean(row.shown_to_reps),
    sortOrder: row.sort_order,
  };
}

function toTravelMode(row) {
  return { id: row.id, name: row.name, sortOrder: row.sort_order };
}

async function getRules(companyId) {
  return toRules(await dayRulesRepository.findRules(companyId));
}

// Day types (active, hidden ones included) and travel modes; adds the built-ins the first
// time a company needs them.
async function catalog(companyId) {
  await dayRulesRepository.ensureDefaults(companyId);
  const [types, modes] = await Promise.all([
    dayRulesRepository.listDayTypes(companyId),
    dayRulesRepository.listTravelModes(companyId),
  ]);
  return {
    dayTypes: types.filter((t) => t.is_active).map(toDayType),
    travelModes: modes.filter((m) => m.is_active).map(toTravelMode),
  };
}

async function getSettings(companyId) {
  const [rules, lists] = await Promise.all([getRules(companyId), catalog(companyId)]);
  return { rules, ...lists };
}

function invalid(message) {
  return new AppError(400, ERROR_CODES.VALIDATION_FAILED, message);
}

function assertUniqueNames(list, what) {
  const seen = new Set();
  list.forEach((item) => {
    const key = item.name.trim().toLowerCase();
    if (seen.has(key)) throw invalid(`Two ${what} are called "${item.name}".`);
    seen.add(key);
  });
}

function assertKnownIds(list, known, what) {
  const ids = new Set(known.map((k) => k.id));
  const unknown = list.find((item) => item.id && !ids.has(item.id));
  if (unknown) throw invalid(`Unknown ${what} id ${unknown.id}.`);
}

// Saves one list: removes what was left out, updates the rest, adds the new ones.
async function saveList(tx, list, ops, ctx) {
  const keep = list.filter((item) => item.id).map((item) => item.id);
  await ops.removeOthers(tx, ctx.companyId, keep, ctx.userId);
  // eslint-disable-next-line no-restricted-syntax -- one statement at a time in a transaction
  for (const item of list) {
    // eslint-disable-next-line no-await-in-loop -- the transaction runs statements in order
    await (item.id ? ops.update : ops.insert)(tx, ctx.companyId, item, ctx.userId);
  }
}

const DAY_TYPE_OPS = {
  removeOthers: dayTypesRepository.deleteOtherDayTypes,
  update: dayTypesRepository.updateDayType,
  insert: dayTypesRepository.insertDayType,
};
const TRAVEL_MODE_OPS = {
  removeOthers: dayTypesRepository.deleteOtherTravelModes,
  update: dayTypesRepository.updateTravelMode,
  insert: dayTypesRepository.insertTravelMode,
};

// A built-in day type left out stays (it can only be hidden).
async function saveSettings(ctx, body) {
  const before = await getSettings(ctx.companyId);
  assertKnownIds(body.dayTypes, before.dayTypes, "day type");
  assertKnownIds(body.travelModes, before.travelModes, "travel mode");
  assertUniqueNames(body.dayTypes, "day types");
  assertUniqueNames(body.travelModes, "travel modes");
  try {
    await db.withTransaction(async (tx) => {
      await dayRulesRepository.saveRules(tx, ctx.companyId, body.rules, ctx.userId);
      await saveList(tx, body.dayTypes, DAY_TYPE_OPS, ctx);
      await saveList(tx, body.travelModes, TRAVEL_MODE_OPS, ctx);
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new AppError(409, ERROR_CODES.CONFLICT, "Names must differ.");
    throw err;
  }
  const after = await getSettings(ctx.companyId);
  await audit(ctx, AUDIT_EVENTS.DAY_RULES_UPDATED, "AttendanceRules", ctx.companyId, before, after);
  return after;
}

module.exports = {
  toRules, toDayType, toTravelMode, getRules, catalog, getSettings, saveSettings,
};
