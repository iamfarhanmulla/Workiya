const requests = require("../services/clientChangeRequest.service");
const decisions = require("../services/clientChangeDecide.service");
const queue = require("../services/clientChangeQueue.service");
const rulesService = require("../services/clientChangeRules.service");
const duplicates = require("../services/clientDuplicates.service");
const fieldVisits = require("../services/fieldVisit.service");
const { requireCompanyId } = require("../services/companyContext");
const { requestContext } = require("./activity.controller");
const { ok } = require("../utils/apiResponse");

// /api/v1/client-changes (and POST /api/v1/days/visits): client changes with approval.
// Services do the checks; this only maps HTTP.

const queryOf = (req) => (req.validated && req.validated.query) || {};
const paramsOf = (req) => (req.validated && req.validated.params) || {};

const MESSAGES = Object.freeze({
  APPROVED: "Approved.",
  PARTLY_APPROVED: "Approved in part.",
  REJECTED: "Rejected.",
  MERGED: "Kept the existing client.",
});

module.exports = {
  async getRules(req, res) {
    const companyId = requireCompanyId(req.user, queryOf(req).companyId);
    return ok(res, await rulesService.rulesFor(companyId));
  },
  async saveRules(req, res) {
    const companyId = requireCompanyId(req.user, req.body.companyId);
    const rules = await rulesService.saveRules({
      companyId,
      userId: req.user.id,
      ip: req.ip,
      userAgent: (req.get("user-agent") || "").slice(0, 500),
    }, req.body.rules);
    return ok(res, rules, "Rules saved.");
  },
  async checkDuplicates(req, res) {
    return ok(res, await duplicates.checkDuplicates(req.user, req.body));
  },
  async create(req, res) {
    const result = await requests.create(requestContext(req), req.body);
    const saved = result.request.type === "LOCATION" && result.request.status === "APPROVED";
    return ok(res, result, saved ? "Location saved." : "Sent for approval.", 201);
  },
  async listMine(req, res) {
    return ok(res, await requests.listMine(req.user, queryOf(req)));
  },
  async withdraw(req, res) {
    return ok(res, await requests.withdraw(requestContext(req), paramsOf(req).id), "Withdrawn.");
  },
  async list(req, res) {
    return ok(res, await queue.list(req.user, queryOf(req)));
  },
  async count(req, res) {
    return ok(res, await queue.count(req.user, queryOf(req)));
  },
  async getOne(req, res) {
    return ok(res, await queue.detail(req.user, paramsOf(req).id, queryOf(req).companyId));
  },
  async decide(req, res) {
    const result = await decisions.decide(requestContext(req), paramsOf(req).id, req.body);
    return ok(res, result, MESSAGES[result.status] || "Saved.");
  },
  async approveMany(req, res) {
    const result = await decisions.approveMany(
      requestContext(req),
      req.body.ids,
      req.body.companyId,
    );
    return ok(res, result, `${result.approved.length} approved.`);
  },
  async addVisit(req, res) {
    const result = await fieldVisits.addVisit(requestContext(req), req.body);
    return ok(res, result, "Visit added.", 201);
  },
};
