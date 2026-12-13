const express = require("express");

const router = express.Router();
const { authorize } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { ROLES } = require("../constants/roles");
const companyModuleService = require("../services/companyModule.service");
const {
  planIdParams, companyModulesBody, companyPlanBody,
} = require("../validators/plan.schemas");
const { ok } = require("../utils/apiResponse");
const {
  getAll, getById, create, update, toggleStatus, remove,
} = require("../controllers/company.controller");

router.use(authorize(ROLES.SUPER_ADMIN));

router.get("/", getAll);
router.get("/:id", getById);
router.post("/", create);
router.put("/:id", update);
router.patch("/:id/status", toggleStatus);
router.delete("/:id", remove);

// A company's modules and plan: WorKiya decides what each company can use.
const byId = validate(planIdParams, "params");
const contextOf = (req) => ({
  companyId: req.validated.params.id,
  userId: req.user.id,
  ip: req.ip,
  userAgent: (req.get("user-agent") || "").slice(0, 500),
});

router.get("/:id/modules", byId, async (req, res) => ok(
  res,
  await companyModuleService.getCompanyModules(req.validated.params.id),
));
router.put("/:id/modules", byId, validate(companyModulesBody), async (req, res) => ok(
  res,
  await companyModuleService.saveModules(contextOf(req), req.body.modules),
  "Modules saved.",
));
router.post("/:id/modules/reset", byId, async (req, res) => ok(
  res,
  await companyModuleService.resetToPlan(contextOf(req)),
  "Modules reset to the plan.",
));
router.put("/:id/plan", byId, validate(companyPlanBody), async (req, res) => ok(
  res,
  await companyModuleService.changePlan(contextOf(req), req.body.plan),
  "Plan changed.",
));

module.exports = router;
