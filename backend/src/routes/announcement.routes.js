const express = require("express");
const { z } = require("zod");
const { validate } = require("../middleware/validate");
const announcementService = require("../services/announcement.service");
const { ok } = require("../utils/apiResponse");

// Announcements from WorKiya for the signed-in person, and closing one.
const router = express.Router();

router.get("/", async (req, res) => ok(res, await announcementService.currentFor(req.user)));
router.post(
  "/:id/dismiss",
  validate(z.object({ id: z.coerce.number().int().positive() }), "params"),
  async (req, res) => {
    await announcementService.dismiss(req.user, req.validated.params.id);
    return ok(res, null, "Closed.");
  },
);

module.exports = router;
