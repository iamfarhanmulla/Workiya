const express = require("express");
const { authorize } = require("../middleware/authorize");
const { ROLES } = require("../constants/roles");
const platformOverview = require("../services/platformOverview.service");
const { ok } = require("../utils/apiResponse");

// WorKiya's own dashboard: totals across every company.
const router = express.Router();
router.use(authorize(ROLES.SUPER_ADMIN));

router.get("/overview", async (_req, res) => ok(res, await platformOverview.overview()));

module.exports = router;
