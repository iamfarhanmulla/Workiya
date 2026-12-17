const workDayService = require("../services/workDay.service");
const workDayEndService = require("../services/workDayEnd.service");
const workDayReadService = require("../services/workDayRead.service");
const workDayReviewService = require("../services/workDayReview.service");
const teamTodayService = require("../services/teamToday.service");
const { requestContext } = require("./activity.controller");
const { ok } = require("../utils/apiResponse");

// /api/v1/days: daily reports (work days). Services do the checks; this only maps HTTP.

const idOf = (req) => req.validated.params.id;
const queryOf = (req) => (req.validated && req.validated.query) || {};

module.exports = {
  async getToday(req, res) {
    return ok(res, await workDayService.getToday(req.user));
  },
  async listCompanions(req, res) {
    return ok(res, await workDayService.companions(req.user));
  },
  async startDay(req, res) {
    const day = await workDayService.start(requestContext(req), req.body);
    const message = day.status === "SUBMITTED" ? "Day sent." : "Day started.";
    return ok(res, day, message, 201);
  },
  async endDay(req, res) {
    const day = await workDayEndService.end(requestContext(req), idOf(req), req.body);
    return ok(res, day, "Day ended and sent.");
  },
  async editDay(req, res) {
    const day = await workDayEndService.edit(requestContext(req), idOf(req), req.body);
    return ok(res, day, "Day saved.");
  },
  async getDay(req, res) {
    return ok(res, await workDayReadService.getDetail(req.user, idOf(req), queryOf(req).companyId));
  },
  async listMine(req, res) {
    return ok(res, await workDayReadService.listMine(req.user, queryOf(req)));
  },
  async listDays(req, res) {
    return ok(res, await workDayReadService.listForReview(req.user, queryOf(req)));
  },
  async teamToday(req, res) {
    return ok(res, await teamTodayService.teamToday(req.user, queryOf(req)));
  },
  async reviewDay(req, res) {
    const day = await workDayReviewService.review(requestContext(req), idOf(req), req.body);
    return ok(res, day, day.status === "APPROVED" ? "Approved." : "Sent back.");
  },
  async approveDays(req, res) {
    const result = await workDayReviewService.approveMany(
      requestContext(req),
      req.body.ids,
      req.body.companyId,
    );
    return ok(res, result, `${result.approved.length} approved.`);
  },
  async unlockDay(req, res) {
    const day = await workDayReviewService.unlock(
      requestContext(req),
      idOf(req),
      req.body.companyId ?? req.query.companyId,
    );
    return ok(res, day, "Day unlocked.");
  },
};
