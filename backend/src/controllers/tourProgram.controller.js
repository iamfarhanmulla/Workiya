const mine = require("../services/tourProgramMine.service");
const days = require("../services/tourProgramDays.service");
const fill = require("../services/tourProgramFill.service");
const sending = require("../services/tourProgramSend.service");
const reviewService = require("../services/tourReview.service");
const comments = require("../services/tourComments.service");
const listService = require("../services/tourProgramList.service");
const remindService = require("../services/tourRemind.service");
const changes = require("../services/tourChangeRequest.service");
const decisions = require("../services/tourChangeDecide.service");
const rulesService = require("../services/tourRules.service");
const { requireCompanyId } = require("../services/companyContext");
const { requestContext } = require("./activity.controller");
const { ok } = require("../utils/apiResponse");

// /api/v1/tour-programs and /api/v1/tour-program-rules: monthly plans. Services do the checks;
// this only maps HTTP.

const queryOf = (req) => (req.validated && req.validated.query) || {};
const paramsOf = (req) => (req.validated && req.validated.params) || {};

module.exports = {
  async getMine(req, res) {
    return ok(res, await mine.getMine(req.user, queryOf(req)));
  },
  async getMyClients(req, res) {
    return ok(res, await mine.clientsMine(req.user, queryOf(req)));
  },
  async saveDay(req, res) {
    const result = await days.saveDay(requestContext(req), paramsOf(req).date, req.body);
    return ok(res, result, "Day saved.");
  },
  async clearDay(req, res) {
    return ok(res, await days.clearDay(requestContext(req), paramsOf(req).date), "Day cleared.");
  },
  async copyLast(req, res) {
    const result = await fill.copyLast(requestContext(req), req.body);
    return ok(res, result, `${result.filled} days copied.`);
  },
  async autoFill(req, res) {
    const result = await fill.autoFillMonth(requestContext(req), req.body);
    return ok(res, result, `${result.filled} days filled.`);
  },
  async send(req, res) {
    const result = await sending.send(requestContext(req), req.body);
    const message = result.program.status === "APPROVED" ? "Plan approved." : "Sent for approval.";
    return ok(res, result, message);
  },
  async withdraw(req, res) {
    return ok(res, await sending.withdraw(requestContext(req), req.body), "Taken back to edit.");
  },
  async requestChange(req, res) {
    const result = await changes.create(requestContext(req), req.body);
    return ok(res, result, "Change request sent.", 201);
  },
  async cancelChange(req, res) {
    return ok(res, await decisions.cancel(requestContext(req), paramsOf(req).id), "Cancelled.");
  },
  async list(req, res) {
    return ok(res, await listService.list(req.user, queryOf(req)));
  },
  async getOne(req, res) {
    return ok(res, await reviewService.getById(req.user, paramsOf(req).id, queryOf(req).companyId));
  },
  async review(req, res) {
    const result = await reviewService.review(requestContext(req), paramsOf(req).id, req.body);
    return ok(res, result, result.status === "APPROVED" ? "Approved." : "Sent back.");
  },
  async approveMany(req, res) {
    const result = await comments.approveMany(
      requestContext(req),
      req.body.ids,
      req.body.companyId,
    );
    return ok(res, result, `${result.approved.length} approved.`);
  },
  async addComment(req, res) {
    const result = await comments.addComment(requestContext(req), paramsOf(req).id, req.body);
    return ok(res, result, "Comment added.", 201);
  },
  async deleteComment(req, res) {
    const result = await comments.deleteComment(
      requestContext(req),
      paramsOf(req).id,
      queryOf(req).companyId,
    );
    return ok(res, result, "Comment removed.");
  },
  async remind(req, res) {
    const result = await remindService.remind(requestContext(req), req.body);
    return ok(res, result, `${result.sent.length} reminded.`);
  },
  async listChanges(req, res) {
    return ok(res, await decisions.list(req.user, queryOf(req)));
  },
  async decideChange(req, res) {
    const result = await decisions.decide(requestContext(req), paramsOf(req).id, req.body);
    return ok(res, result, result.status === "APPROVED" ? "Change approved." : "Change declined.");
  },
  async getRules(req, res) {
    const companyId = requireCompanyId(req.user, queryOf(req).companyId);
    return ok(res, await rulesService.getSettings(companyId));
  },
  async saveRules(req, res) {
    const companyId = requireCompanyId(req.user, req.body.companyId ?? req.query.companyId);
    const settings = await rulesService.saveSettings({
      companyId,
      userId: req.user.id,
      ip: req.ip,
      userAgent: (req.get("user-agent") || "").slice(0, 500),
    }, req.body.rules);
    return ok(res, settings, "Rules saved.");
  },
};
