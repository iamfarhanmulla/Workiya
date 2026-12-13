const express = require("express");
const { authorize } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { ROLES } = require("../constants/roles");
const planService = require("../services/plan.service");
const { planBody, planIdParams } = require("../validators/plan.schemas");
const { ok } = require("../utils/apiResponse");
const { MODULES, MODULE_GROUPS } = require("../constants/modules");

// Plans (WorKiya only): modules, user limit and price per user of each plan.
const router = express.Router();
router.use(authorize(ROLES.SUPER_ADMIN));

const contextOf = (req) => ({
  userId: req.user.id,
  ip: req.ip,
  userAgent: (req.get("user-agent") || "").slice(0, 500),
});

router.get("/", async (_req, res) => ok(res, await planService.list()));

// Every module (for the plan form and the module cards), grouped as in the menu.
router.get("/modules", (_req, res) => ok(res, {
  groups: MODULE_GROUPS,
  modules: MODULES.map((m) => ({
    key: m.key,
    name: m.name,
    description: m.description,
    group: m.group,
    core: Boolean(m.core),
    comingSoon: Boolean(m.comingSoon),
  })),
}));

router.post("/", validate(planBody), async (req, res) => {
  const plan = await planService.create(contextOf(req), req.body);
  return ok(res, plan, "Plan added.", 201);
});

router.put("/:id", validate(planIdParams, "params"), validate(planBody), async (req, res) => {
  const plan = await planService.update(contextOf(req), req.validated.params.id, req.body);
  return ok(res, plan, "Plan saved.");
});

module.exports = router;
