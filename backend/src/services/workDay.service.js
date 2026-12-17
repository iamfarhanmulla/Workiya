const db = require("../config/db");
const workDayRepository = require("../repositories/workDay.repository");
const linksRepository = require("../repositories/workDayLinks.repository");
const visitsRepository = require("../repositories/workDayVisits.repository");
const dayRulesRepository = require("../repositories/dayRules.repository");
const dayRulesService = require("./dayRules.service");
const workDayClose = require("./workDayClose.service");
const audit = require("./audit.service");
const { dayContext, viewOf } = require("./dayContext");
const { requireCompanyId } = require("./companyContext");
const { isLocked, isPendingPast } = require("./dayStatus");
const { dayKm, withLiveKm } = require("./dayKm");
const { toWorkDayDto, dayFacts } = require("./dto/workDay.dto");
const { dayError, invalid } = require("./dayErrors");
const { isUniqueViolation } = require("../repositories/sqlErrors");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { COUNTS_AS } = require("../constants/dayRules");

// The person's own day: what to show when they open it, and starting it.

function toPlan(rows) {
  return {
    planned: rows.reduce((sum, r) => sum + r.count, 0),
    byType: rows.map((r) => ({ code: r.code ?? null, plural: r.plural, count: r.count })),
    areas: [...new Set(rows.flatMap((r) => r.areas || []))].sort(),
  };
}

function startPoint(row) {
  return row ? { latitude: row.start_latitude, longitude: row.start_longitude } : null;
}

// Km so far: the start point and today's visits (straight line).
function kmSoFar(dayRow, points) {
  if (dayRow && dayRow.status !== "IN_PROGRESS") return dayRow.km_reported ?? dayRow.km_auto;
  return dayKm(startPoint(dayRow), points, null);
}

async function getToday(user) {
  const companyId = requireCompanyId(user);
  await workDayClose.closeStaleForUser(companyId, user.id);
  const ctx = await dayContext(companyId);
  const [catalog, dayRow, pendingRows, planRows, points, reviewer] = await Promise.all([
    dayRulesService.catalog(companyId),
    workDayRepository.findByUserDate(companyId, user.id, ctx.today, ctx.stats),
    workDayRepository.findUnsentBefore(companyId, user.id, ctx.today, ctx.stats),
    visitsRepository.planSummary(companyId, user.id, ctx.today),
    visitsRepository.pointsOn(companyId, user.id, ctx.today),
    linksRepository.managerOf(user.id),
  ]);
  const view = viewOf(ctx, user);
  return {
    date: ctx.today,
    rules: ctx.rules,
    dayTypes: catalog.dayTypes.filter((t) => t.shownToReps),
    travelModes: catalog.travelModes,
    day: dayRow ? toWorkDayDto(withLiveKm(dayRow, points, ctx.rules.kmAuto), view) : null,
    pending: pendingRows.map((row) => toWorkDayDto(row, view)),
    plan: toPlan(planRows),
    kmSoFar: kmSoFar(dayRow, points),
    reviewer: reviewer ?? null,
  };
}

async function companions(user) {
  const companyId = requireCompanyId(user);
  return linksRepository.listCompanions(companyId, user.id);
}

async function checkedCompanions(companyId, ids, userId) {
  const unique = [...new Set(ids || [])];
  if (unique.length === 0) return [];
  const valid = await linksRepository.validCompanionIds(companyId, unique, userId);
  if (valid.length !== unique.length) {
    throw invalid("Pick people of your company (not yourself) as companions.");
  }
  return unique;
}

async function checkedDayType(companyId, body) {
  const type = await dayRulesRepository.findDayType(companyId, body.dayTypeId);
  if (!type || !type.is_active) throw invalid("Choose one of the company's day types.");
  if (body.travelModeId) {
    const modes = await dayRulesRepository.listTravelModes(companyId);
    if (!modes.some((m) => m.id === body.travelModeId && m.is_active)) {
      throw invalid("Choose one of the company's travel modes.");
    }
  }
  return type;
}

// Refuses a second start, a start while an earlier day waits to be sent, and a start without
// location when the day type needs it (leave and holiday types never need one).
async function assertCanStart(ctx, userId, type, body) {
  const existing = await workDayRepository.findByUserDate(
    ctx.companyId,
    userId,
    ctx.today,
    ctx.stats,
  );
  if (existing) throw dayError("DAY_ALREADY_STARTED");
  if (ctx.rules.finishYesterdayFirst) {
    const pending = await workDayRepository.findUnsentBefore(
      ctx.companyId,
      userId,
      ctx.today,
      ctx.stats,
    );
    const open = pending.map(dayFacts).filter((d) => isPendingPast(d, ctx.today)
      && !isLocked(d, ctx.rules, ctx.today, ctx.timeZone));
    if (open.length > 0) throw dayError("DAY_PENDING_PREVIOUS");
  }
  const hasPoint = body.latitude !== undefined && body.latitude !== null
    && body.longitude !== undefined && body.longitude !== null;
  const working = type.counts_as === COUNTS_AS.PRESENT;
  if (working && type.location_needed && ctx.rules.locationRequired && !hasPoint) {
    throw dayError("LOCATION_REQUIRED");
  }
}

async function insertDay(ctx, userId, type, body, companionIds) {
  try {
    return await db.withTransaction(async (tx) => {
      const id = await workDayRepository.insert(tx, {
        ...body,
        companyId: ctx.companyId,
        userId,
        workDate: ctx.today,
        sendNow: type.counts_as !== COUNTS_AS.PRESENT,
      });
      await linksRepository.replaceLinks(tx, "companions", {
        companyId: ctx.companyId, dayId: id, ids: companionIds, userId,
      });
      return id;
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw dayError("DAY_ALREADY_STARTED");
    throw err;
  }
}

// context: { user, ip, userAgent }. Leave and holiday days are sent at once.
async function start(context, body) {
  const { user } = context;
  const companyId = requireCompanyId(user);
  await workDayClose.closeStaleForUser(companyId, user.id);
  const ctx = await dayContext(companyId);
  const type = await checkedDayType(companyId, body);
  await assertCanStart(ctx, user.id, type, body);
  const companionIds = await checkedCompanions(companyId, body.companionIds, user.id);
  const id = await insertDay(ctx, user.id, type, body, companionIds);
  const dto = toWorkDayDto(
    await workDayRepository.findById(companyId, id, ctx.stats),
    viewOf(ctx, user),
  );
  await audit.log({
    eventType: AUDIT_EVENTS.DAY_STARTED,
    entityType: "WorkDay",
    entityId: id,
    companyId,
    performedBy: user.id,
    newValue: dto,
    ipAddress: context.ip,
    userAgent: context.userAgent,
  });
  return dto;
}

module.exports = {
  getToday, companions, start, checkedCompanions, toPlan, kmSoFar,
};
