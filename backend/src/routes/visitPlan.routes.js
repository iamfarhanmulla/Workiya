const express = require("express");
const { authorize } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { requireModule } = require("../middleware/requireModule");
const { requirePermission } = require("../middleware/requirePermission");
const { ROLES } = require("../constants/roles");
const { MODULE_KEYS } = require("../constants/modules");
const controller = require("../controllers/visitPlan.controller");
const {
  planBody, markMissedBody, coverageQuery, trendQuery,
} = require("../validators/visitPlan.schemas");

const generate = requirePermission("VISIT_PLANS", "ADD");
const admins = authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN);

// Mounted at /visit-plans
const visitPlanRouter = express.Router();
const visitPlans = requireModule(MODULE_KEYS.VISIT_PLANS);
visitPlanRouter.post("/preview", visitPlans, generate, validate(planBody), controller.preview);
visitPlanRouter.post("/mark-missed", admins, validate(markMissedBody), controller.markMissed);
visitPlanRouter.post("/", visitPlans, generate, validate(planBody), controller.generate);

// Mounted at /reports. Role access decides who may see them; the service limits each person to
// their own, their team's or the company's numbers.
const reportRouter = express.Router();
reportRouter.use(requireModule(MODULE_KEYS.REPORTS));
reportRouter.use(requirePermission("REPORTS", "VIEW"));
reportRouter.get("/coverage", validate(coverageQuery, "query"), controller.coverage);
reportRouter.get("/trend", validate(trendQuery, "query"), controller.trend);

// Mounted at /jobs BEFORE authenticate: Vercel Cron calls it with the CRON_SECRET bearer token.
const jobRouter = express.Router();
jobRouter.get("/missed-visits", controller.cronMissedVisits);

module.exports = { visitPlanRouter, reportRouter, jobRouter };
