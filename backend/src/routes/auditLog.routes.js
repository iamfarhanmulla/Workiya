const express = require("express");
const { z } = require("zod");
const { authorize } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { ROLES } = require("../constants/roles");
const { AUDIT_CATEGORIES } = require("../constants/auditCategories");
const auditLogService = require("../services/auditLog.service");
const { ok } = require("../utils/apiResponse");

// The audit log (WorKiya only): every important change in every company. Entries can only
// be read; the database refuses to change or delete them.
const router = express.Router();
router.use(authorize(ROLES.SUPER_ADMIN));

const auditQuery = z.object({
  companyId: z.coerce.number().int().positive().optional(),
  category: z.enum(AUDIT_CATEGORIES.map((c) => c.key)).optional(),
  eventType: z.string().regex(/^[A-Z][A-Z_]{2,99}$/, "Unknown event.").optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10000)
    .optional(),
});
const byQuery = validate(auditQuery, "query");

router.get("/", byQuery, async (req, res) => ok(
  res,
  await auditLogService.list(req.validated.query),
));

router.get("/events", (_req, res) => ok(res, auditLogService.eventChoices()));

// A CSV file, not the usual JSON wrapper: the browser saves it as a download.
router.get("/export", byQuery, async (req, res) => {
  const { csv } = await auditLogService.exportCsv({
    userId: req.user.id,
    ip: req.ip,
    userAgent: (req.get("user-agent") || "").slice(0, 500),
  }, req.validated.query);
  const day = new Date().toISOString().slice(0, 10);
  res.set("Content-Type", "text/csv; charset=utf-8");
  res.set("Content-Disposition", `attachment; filename="workiya-audit-log-${day}.csv"`);
  res.set("Cache-Control", "no-store");
  return res.send(csv);
});

module.exports = router;
