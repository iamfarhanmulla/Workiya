const express = require("express");
const { z } = require("zod");
const { authorize } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { ROLES } = require("../constants/roles");
const systemService = require("../services/system.service");
const announcementService = require("../services/announcement.service");
const { ok } = require("../utils/apiResponse");

// WorKiya's System page: health, failed emails, sign-in problems, announcements.
const router = express.Router();
router.use(authorize(ROLES.SUPER_ADMIN));

const contextOf = (req) => ({
  userId: req.user.id,
  ip: req.ip,
  userAgent: (req.get("user-agent") || "").slice(0, 500),
});
const byId = validate(z.object({ id: z.coerce.number().int().positive() }), "params");

router.get("/health", async (_req, res) => ok(res, await systemService.health()));
router.get("/failed-emails", async (_req, res) => ok(res, await systemService.failedEmails()));
router.get("/security", async (_req, res) => ok(res, await systemService.security()));
router.post("/users/:id/unlock", byId, async (req, res) => {
  await systemService.unlock(contextOf(req), req.validated.params.id);
  return ok(res, null, "Account unlocked.");
});

const announcementBody = z.object({
  title: z.string().trim().min(1, "Add a title.").max(120),
  body: z.string().trim().min(1, "Add the message.").max(1000),
  level: z.enum(["INFO", "WARNING", "IMPORTANT"]),
  companyIds: z.array(z.number().int().positive()).max(500).optional(),
  roleCodes: z.array(z.enum([ROLES.ADMIN, ROLES.MANAGER, ROLES.EMPLOYEE])).max(3).optional(),
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
  isActive: z.boolean().optional(),
}).refine((b) => !b.startsAt || !b.endsAt || b.endsAt > b.startsAt, {
  message: "The end must be after the start.", path: ["endsAt"],
});

router.get("/announcements", async (_req, res) => ok(res, await announcementService.list()));
router.post("/announcements", validate(announcementBody), async (req, res) => ok(
  res,
  await announcementService.create(contextOf(req), req.body),
  "Announcement saved.",
  201,
));
router.put("/announcements/:id", byId, validate(announcementBody), async (req, res) => ok(
  res,
  await announcementService.update(contextOf(req), req.validated.params.id, req.body),
  "Announcement saved.",
));
router.delete("/announcements/:id", byId, async (req, res) => {
  await announcementService.remove(contextOf(req), req.validated.params.id);
  return ok(res, null, "Announcement deleted.");
});

module.exports = router;
