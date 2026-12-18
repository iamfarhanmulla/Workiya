// Checks of a planned day before it is written: the date can be planned, the day type is one
// people may plan with, areas belong to the company, clients are the person's own and joint
// working is with someone up their "Reports to" chain.
const tourPlanData = require("../repositories/tourPlanData.repository");
const { plannableDayTypes } = require("./tourContext");
const { monthState, dowOf } = require("./tourCalendar");
const { tourError, invalid, notOwnClient } = require("./tourErrors");
const { MAX_MANAGER_LEVELS, MAX_CLIENTS_PER_DAY } = require("../constants/tourRules");

// The month of the date must be open (this month or the next two) and the date not past.
function checkMonth(ctx, month) {
  const state = monthState(month, ctx.today);
  if (state === "CLOSED") throw tourError("TOUR_MONTH_CLOSED");
  if (state === "TOO_FAR") throw invalid("Plan this month or the next two.");
}

function checkDate(ctx, date) {
  checkMonth(ctx, date.slice(0, 7));
  if (date < ctx.today) throw tourError("TOUR_DAY_PAST");
  if ((ctx.weekOff || []).map(Number).includes(dowOf(date))) {
    throw invalid("This date is a week off and cannot be planned.");
  }
}

const unique = (ids) => [...new Set(ids || [])];

async function ownClientIds(companyId, userId) {
  const rows = await tourPlanData.clientsFor(companyId, [userId]);
  return new Set(rows.filter((r) => r.assigned).map((r) => r.id));
}

async function checkAreas(companyId, areaIds) {
  const valid = await tourPlanData.validAreaIds(companyId, areaIds);
  if (valid.length !== areaIds.length) throw invalid("Choose areas of your company.");
}

async function checkJoint(companyId, userId, jointUserId) {
  if (!jointUserId) return null;
  const chain = await tourPlanData.managerChain(companyId, userId, MAX_MANAGER_LEVELS);
  if (!chain.some((p) => p.id === jointUserId)) {
    throw invalid("Joint working is with someone you report to.");
  }
  return jointUserId;
}

// body: { dayTypeId, areaIds?, accountIds?, jointUserId?, note? } ->
// { dayType, dayTypeId, areaIds, accountIds, jointUserId, note }. Areas and clients are dropped
// for a day type without visits.
async function checkDayInput(ctx, userId, body) {
  const dayType = plannableDayTypes(ctx).find((t) => t.id === body.dayTypeId);
  if (!dayType) throw invalid("Choose one of the company's day types.");
  const field = dayType.visitsExpected;
  const areaIds = field ? unique(body.areaIds) : [];
  const accountIds = field ? unique(body.accountIds) : [];
  if (accountIds.length > MAX_CLIENTS_PER_DAY) {
    throw invalid(`Plan at most ${MAX_CLIENTS_PER_DAY} clients a day.`);
  }
  await checkAreas(ctx.companyId, areaIds);
  if (accountIds.length > 0) {
    const own = await ownClientIds(ctx.companyId, userId);
    if (accountIds.some((id) => !own.has(id))) throw notOwnClient();
  }
  const jointUserId = await checkJoint(ctx.companyId, userId, body.jointUserId ?? null);
  const note = body.note ? String(body.note).trim() || null : null;
  return {
    dayType, dayTypeId: dayType.id, areaIds, accountIds, jointUserId, note,
  };
}

module.exports = {
  checkMonth, checkDate, checkDayInput, ownClientIds,
};
