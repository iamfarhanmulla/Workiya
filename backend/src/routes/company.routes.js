const express = require("express");

const router = express.Router();
const { authorize } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { ROLES } = require("../constants/roles");
const companyModuleService = require("../services/companyModule.service");
const permissionService = require("../services/permission.service");
const companyPage = require("../services/companyPage.service");
const permissionSchemas = require("../validators/permission.schemas");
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

// Everything the company's page shows at once.
router.get("/:id/overview", byId, async (req, res) => ok(
  res,
  await companyPage.overview(req.validated.params.id),
));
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

// A company's Role access: what its Managers and Employees may do in each module.
router.get(
  "/:id/permissions",
  byId,
  validate(permissionSchemas.roleQuery, "query"),
  async (req, res) => ok(
    res,
    await permissionService.getGrid(req.validated.params.id, req.validated.query.role),
  ),
);
router.put(
  "/:id/permissions",
  byId,
  validate(permissionSchemas.gridBody),
  async (req, res) => ok(
    res,
    await permissionService.saveGrid(contextOf(req), req.body.role, req.body.modules),
    "Access saved.",
  ),
);
router.post(
  "/:id/permissions/reset",
  byId,
  validate(permissionSchemas.resetBody),
  async (req, res) => ok(
    res,
    await permissionService.resetRole(contextOf(req), req.body.role),
    "Access reset to the defaults.",
  ),
);
router.post(
  "/:id/permissions/copy",
  byId,
  validate(permissionSchemas.copyBody),
  async (req, res) => {
    await permissionService.copyFrom(contextOf(req), req.body.fromCompanyId);
    return ok(res, null, "Access copied.");
  },
);
router.get(
  "/:id/permissions/history",
  byId,
  validate(permissionSchemas.historyQuery, "query"),
  async (req, res) => ok(
    res,
    await permissionService.history(req.validated.params.id, req.validated.query.page),
  ),
);

module.exports = router;
