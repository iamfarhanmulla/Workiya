const attendanceService = require("../services/attendance.service");
const dayRulesService = require("../services/dayRules.service");
const { requireCompanyId } = require("../services/companyContext");
const { ok } = require("../utils/apiResponse");

// /api/v1/attendance (worked out from daily reports) and /api/v1/day-rules (Settings).

const queryOf = (req) => (req.validated && req.validated.query) || {};

module.exports = {
  async teamMonth(req, res) {
    return ok(res, await attendanceService.teamMonth(req.user, queryOf(req)));
  },
  async myMonth(req, res) {
    return ok(res, await attendanceService.myMonth(req.user, queryOf(req)));
  },
  async getDayRules(req, res) {
    const companyId = requireCompanyId(req.user, queryOf(req).companyId);
    return ok(res, await dayRulesService.getSettings(companyId));
  },
  // Only SUPER_ADMIN may name a company (body or query).
  async saveDayRules(req, res) {
    const companyId = requireCompanyId(req.user, req.body.companyId ?? req.query.companyId);
    const settings = await dayRulesService.saveSettings({
      companyId,
      userId: req.user.id,
      ip: req.ip,
      userAgent: (req.get("user-agent") || "").slice(0, 500),
    }, req.body);
    return ok(res, settings, "Rules saved.");
  },
};
