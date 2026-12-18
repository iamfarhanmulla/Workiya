const workDayRepository = require("../repositories/workDay.repository");
const linksRepository = require("../repositories/workDayLinks.repository");
const visitsRepository = require("../repositories/workDayVisits.repository");
const { lockedUpdate, auditDay, reload } = require("./workDayWrite");
const { dayContext, viewOf } = require("./dayContext");
const { requireCompanyId } = require("./companyContext");
const { isLocked, isUnsent } = require("./dayStatus");
const { dayKm } = require("./dayKm");
const { toWorkDayDto, dayFacts, offPlanCount } = require("./dto/workDay.dto");
const {
  dayError, invalid, wrongStatus,
} = require("./dayErrors");
const { notFound } = require("./dayAccess");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { DAY_STATUSES } = require("../constants/dayRules");

// Ending and sending one's day, and fixing it after sending (edit until reviewed; a day sent
// back is always editable and goes back for review).

const has = (value) => value !== undefined && value !== null;

async function ownDay(user, id) {
  const companyId = requireCompanyId(user);
  const ctx = await dayContext(companyId);
  const row = await workDayRepository.findById(companyId, id, ctx.stats);
  if (!row || row.user_id !== user.id) throw notFound();
  return { ctx, row };
}

// Planned visits not done each need a reason when the day type expects visits. Returns the
// reasons to store (only for those visits).
async function checkedReasons(ctx, row, given = []) {
  const notDone = await visitsRepository.plannedNotDone(ctx.companyId, row.id);
  const byId = new Map(given.map((r) => [r.activityId, r.reason.trim()]));
  const missing = notDone.filter((v) => !byId.get(v.activity_id));
  if (row.dt_visits_expected && missing.length > 0) {
    const names = missing.map((v) => v.client_name || `#${v.activity_id}`).join(", ");
    throw invalid(`Give a reason for each planned visit not done: ${names}.`);
  }
  return notDone.filter((v) => byId.get(v.activity_id))
    .map((v) => ({ activityId: v.activity_id, reason: byId.get(v.activity_id) }));
}

// Visits not in the person's APPROVED monthly plan need a reason when the day type expects
// visits and the company flags them. The reason given now, else the one stored, counts.
function assertOffPlanReason(ctx, row, body) {
  const count = offPlanCount(row, { flagOffPlan: ctx.flagOffPlan });
  if (!row.dt_visits_expected || count === 0) return;
  const reason = body.offPlanReason !== undefined ? body.offPlanReason : row.off_plan_reason;
  if (reason && reason.trim()) return;
  throw invalid(`offPlanReason: Say why ${count === 1 ? "this visit was" : "these visits were"}`
    + " not in your approved plan.");
}

async function checkedAreas(companyId, ids = []) {
  const unique = [...new Set(ids)];
  const valid = await linksRepository.validAreaIds(companyId, unique);
  if (valid.length !== unique.length) throw invalid("Pick areas of your company.");
  return unique;
}

// The report part shared by end and edit: areas, reasons, km, stay, highlight.
async function writeReport(tx, ctx, { row, body, userId }) {
  const keys = { companyId: ctx.companyId, dayId: row.id, userId };
  if (body.areaIds) {
    await linksRepository.replaceLinks(tx, "areas", { ...keys, ids: body.areaIds });
  }
  if (body.missedReasons) {
    await linksRepository.replaceMissedReasons(tx, { ...keys, reasons: body.missedReasons });
  }
}

function reportFields(body) {
  const fields = {};
  ["kmReported", "stay", "highlight"].forEach((key) => {
    if (body[key] !== undefined) fields[key] = body[key];
  });
  if (body.offPlanReason !== undefined) fields.offPlanReason = body.offPlanReason || null;
  return fields;
}

async function workedOutKm(ctx, row, endPoint) {
  if (!ctx.rules.kmAuto) return null;
  const points = await visitsRepository.checkInPoints(ctx.companyId, [row.id]);
  return dayKm({ latitude: row.start_latitude, longitude: row.start_longitude }, points, endPoint);
}

function endFields(row, body) {
  if (row.status === DAY_STATUSES.AUTO_CLOSED && !has(body.latitude)) return {};
  return {
    ...(row.status === DAY_STATUSES.IN_PROGRESS ? { endedAt: "NOW" } : {}),
    endLatitude: body.latitude ?? null,
    endLongitude: body.longitude ?? null,
    endAccuracyM: body.accuracyM ?? null,
    endAddress: body.address ?? null,
  };
}

function assertSendable(ctx, row, body) {
  if (!isUnsent(row.status)) throw wrongStatus("This day is already sent.");
  if (isLocked(dayFacts(row), ctx.rules, ctx.today, ctx.timeZone)) throw dayError("DAY_LOCKED");
  const needsPoint = row.status === DAY_STATUSES.IN_PROGRESS && row.dt_location_needed
    && ctx.rules.locationRequired;
  if (needsPoint && !(has(body.latitude) && has(body.longitude))) {
    throw dayError("LOCATION_REQUIRED");
  }
}

// POST /days/:id/end: ends an open day (or sends a closed one) and sends it for review.
async function end(context, id, body) {
  const { ctx, row } = await ownDay(context.user, id);
  assertSendable(ctx, row, body);
  assertOffPlanReason(ctx, row, body);
  const missedReasons = await checkedReasons(ctx, row, body.missedReasons);
  const areaIds = await checkedAreas(ctx.companyId, body.areaIds);
  const ends = endFields(row, body);
  const endPoint = has(ends.endLatitude)
    ? { latitude: ends.endLatitude, longitude: ends.endLongitude } : null;
  const kmAuto = await workedOutKm(ctx, row, endPoint);
  await lockedUpdate(ctx, row, async (tx) => {
    await workDayRepository.update(tx, ctx.companyId, id, {
      ...ends, ...reportFields(body), kmAuto, status: "SUBMITTED", submittedAt: "NOW",
    }, context.user.id);
    await writeReport(tx, ctx, {
      row, body: { ...body, areaIds, missedReasons }, userId: context.user.id,
    });
  });
  const after = await reload(ctx, context.user, id);
  await auditDay(context, AUDIT_EVENTS.DAY_ENDED, {
    ctx, id, before: { status: row.status, autoClosed: Boolean(row.auto_closed) }, after,
  });
  return after;
}

function assertEditable(ctx, row) {
  if (row.status === DAY_STATUSES.SENT_BACK) return;
  if (row.status === DAY_STATUSES.SUBMITTED && ctx.rules.editAfterSend) return;
  throw wrongStatus(row.status === DAY_STATUSES.SUBMITTED
    ? "Your company does not allow changes after sending."
    : "Only a sent day that is not reviewed yet, or one sent back, can be changed.");
}

// PATCH /days/:id: fixes a sent day; a day sent back goes back for review.
async function edit(context, id, body) {
  const { ctx, row } = await ownDay(context.user, id);
  assertEditable(ctx, row);
  assertOffPlanReason(ctx, row, body);
  const changes = { ...body };
  if (body.missedReasons) {
    changes.missedReasons = await checkedReasons(ctx, row, body.missedReasons);
  }
  if (body.areaIds) changes.areaIds = await checkedAreas(ctx.companyId, body.areaIds);
  const before = toWorkDayDto(row, viewOf(ctx, context.user));
  const resend = row.status === DAY_STATUSES.SENT_BACK
    ? { status: "SUBMITTED", submittedAt: "NOW" } : {};
  await lockedUpdate(ctx, row, async (tx) => {
    await workDayRepository.update(tx, ctx.companyId, id, {
      ...reportFields(changes), ...resend,
    }, context.user.id);
    await writeReport(tx, ctx, { row, body: changes, userId: context.user.id });
  });
  const after = await reload(ctx, context.user, id);
  await auditDay(context, AUDIT_EVENTS.DAY_UPDATED, {
    ctx, id, before, after: { ...after, resent: Boolean(resend.status) },
  });
  return after;
}

module.exports = {
  end, edit, checkedReasons, checkedAreas, endFields, reportFields, assertOffPlanReason,
};
