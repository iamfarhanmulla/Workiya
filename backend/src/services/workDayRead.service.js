const listRepository = require("../repositories/workDayList.repository");
const visitsRepository = require("../repositories/workDayVisits.repository");
const historyRepository = require("../repositories/workDayHistory.repository");
const { dayContext, viewOf } = require("./dayContext");
const { requireCompanyId } = require("./companyContext");
const { peopleScope, othersSql, viewableDay } = require("./dayAccess");
const { can } = require("./access");
const { toIso } = require("./dto/activity.dto");
const { toWorkDayDto } = require("./dto/workDay.dto");
const { buildHistory } = require("./dayHistory");
const { monthDates } = require("./dayClock");
const { withLiveKm } = require("./dayKm");

// Reading daily reports: one day in full, a person's own month, a reviewer's tabs.

// offPlanOn: the person has an APPROVED monthly plan for the month and the company flags
// visits not in it; then a done visit that is not a planned visit of the day is "offPlan".
function toVisit(row, offPlanOn = false) {
  return {
    submissionId: row.submission_id ?? null,
    activityId: row.activity_id,
    time: toIso(row.at),
    client: {
      id: row.client_id ?? null,
      name: row.client_name ?? null,
      typeName: row.client_type ?? null,
      category: row.client_category ?? null,
      listStatus: row.client_list_status ?? null,
    },
    // A client someone asked to add, still waiting for approval (or rejected).
    clientPending: row.client_list_status === "PENDING",
    clientRejected: row.client_list_status === "REJECTED",
    area: row.area_name ?? null,
    checkIn: row.check_in_latitude === null || row.check_in_latitude === undefined ? null : {
      latitude: Number(row.check_in_latitude), longitude: Number(row.check_in_longitude),
    },
    minutes: row.minutes ?? null,
    distanceM: row.distance_m ?? null,
    far: Boolean(row.far),
    planned: Boolean(row.planned),
    done: Boolean(row.done),
    offPlan: Boolean(offPlanOn && row.done && !row.planned),
    outcome: row.outcome ?? null,
    reason: row.reason ?? null,
    companions: row.companions || [],
    hasSavedLocation: Boolean(row.has_saved_location),
    locationRequest: row.location_request && row.location_request.id ? {
      id: row.location_request.id,
      kind: row.location_request.kind ?? null,
      status: row.location_request.status,
    } : null,
  };
}

// Check-in points of the day's visits (for the km of an open day).
function checkInPointsOf(visits) {
  return visits.filter((v) => v.check_in_latitude !== null && v.check_in_latitude !== undefined)
    .map((v) => ({ at: v.at, latitude: v.check_in_latitude, longitude: v.check_in_longitude }));
}

// GET /days/:id: the day, its visits and its timeline. An open day shows its km so far.
async function getDetail(user, id, companyId) {
  const { ctx, row, access } = await viewableDay(user, id, companyId);
  const [visits, entries] = await Promise.all([
    visitsRepository.visitList(ctx.companyId, id, ctx.stats.farMeters),
    historyRepository.auditEntries(ctx.companyId, id, row.started_at),
  ]);
  const view = viewOf(ctx, user, access.mayReview);
  const offPlanOn = Boolean(row.tp_approved) && view.flagOffPlan;
  return {
    ...toWorkDayDto(withLiveKm(row, checkInPointsOf(visits), ctx.rules.kmAuto), view),
    visitList: visits.map((visit) => toVisit(visit, offPlanOn)),
    history: buildHistory(entries, row),
  };
}

function paging(query) {
  return { page: query.page, pageSize: query.pageSize };
}

// GET /days/mine: the person's own days of a month, or all their days (newest first) when
// no month is given.
async function listMine(user, query) {
  const companyId = requireCompanyId(user);
  const ctx = await dayContext(companyId);
  const dates = query.month ? monthDates(query.month) : null;
  const { total, rows } = await listRepository.listMine({
    companyId,
    userId: user.id,
    from: dates ? dates[0] : null,
    to: dates ? dates[dates.length - 1] : null,
    farMeters: ctx.stats.farMeters,
  }, paging(query));
  const view = viewOf(ctx, user);
  return {
    items: rows.map((row) => toWorkDayDto(row, view)),
    total,
    page: query.page,
    pageSize: query.pageSize,
  };
}

// GET /days: a reviewer's list. Managers see their team (not themselves), admins the company.
async function listForReview(user, query) {
  const companyId = requireCompanyId(user, query.companyId);
  const ctx = await dayContext(companyId);
  const params = {};
  const scopeSql = othersSql(peopleScope(user, companyId), "w.user_id", params);
  const { total, rows, counts } = await listRepository.listForReview(params, {
    ...query,
    companyId,
    scopeSql,
    today: ctx.today,
    farMeters: ctx.stats.farMeters,
    lateAfter: ctx.rules.lateAfter,
    flagOffPlan: ctx.flagOffPlan !== false,
  }, paging(query));
  // Everyone listed is in the viewer's reach; capabilities() never lets anyone review their own.
  const view = viewOf(ctx, user, can(user, "DAILY_REPORTS", "APPROVE"));
  return {
    items: rows.map((row) => toWorkDayDto(row, view)),
    total,
    page: query.page,
    pageSize: query.pageSize,
    counts,
  };
}

module.exports = {
  getDetail, listMine, listForReview, toVisit,
};
