const express = require("express");
const { z } = require("zod");
const { authorize } = require("../middleware/authorize");
const { requirePermission } = require("../middleware/requirePermission");
const { validate } = require("../middleware/validate");
const { ROLES } = require("../constants/roles");
const teamService = require("../services/team.service");
const { teamManagerId } = require("../services/tenantScope");
const { companyOf, contextOf } = require("../controllers/setup.controller");
const { companyQuerySchema } = require("../validators/settings.schemas");
const { ok } = require("../utils/apiResponse");

// Team structure: who reports to whom (any number of levels), and handing a leaving person's
// work to their replacement.
const router = express.Router();

const takeOverSchema = z.object({
  companyId: z.coerce.number().int().positive().optional(),
  fromUserId: z.number().int().positive(),
  toUserId: z.number().int().positive(),
});

router.get(
  "/",
  requirePermission("PEOPLE", "VIEW"),
  validate(companyQuerySchema, "query"),
  async (req, res) => ok(
    res,
    await teamService.tree(companyOf(req), teamManagerId(req.user, "PEOPLE")),
  ),
);

// GET /team/reports-to?role=EMPLOYEE|MANAGER[&personId][&companyId]: who a person may report
// to, for the people forms (admins only).
const reportsToQuery = z.object({
  companyId: z.coerce.number().int().positive().optional(),
  role: z.enum([ROLES.EMPLOYEE, ROLES.MANAGER]),
  personId: z.coerce.number().int().positive().optional(),
});

router.get(
  "/reports-to",
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validate(reportsToQuery, "query"),
  async (req, res) => {
    const { role, personId } = req.validated.query;
    return ok(res, await teamService.reportsToOptions(companyOf(req), role, personId));
  },
);

router.post(
  "/take-over",
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validate(takeOverSchema),
  async (req, res) => {
    const moved = await teamService.takeOver(contextOf(req), req.body);
    return ok(res, moved, "Work handed over.");
  },
);

module.exports = router;
