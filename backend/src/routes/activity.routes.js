const express = require("express");
const { validate } = require("../middleware/validate");
const { requirePermission } = require("../middleware/requirePermission");
const activityController = require("../controllers/activity.controller");
const submissionController = require("../controllers/submission.controller");
const {
  idParams, listActivitiesQuery, createActivityBody, updateActivityBody, activityStatusBody,
} = require("../validators/activity.schemas");
const { createSubmissionBody } = require("../validators/submission.schemas");

const router = express.Router();
const view = requirePermission("VISITS", "VIEW");
const withId = validate(idParams, "params");

router.get("/", view, validate(listActivitiesQuery, "query"), activityController.getAll);
router.get("/:id", view, withId, activityController.getById);
router.post(
  "/",
  requirePermission("VISITS", "ADD"),
  validate(createActivityBody),
  activityController.create,
);
router.put(
  "/:id",
  requirePermission("VISITS", "EDIT"),
  withId,
  validate(updateActivityBody),
  activityController.update,
);
// Doing your own visit is always allowed: anyone signed in, and the service lets only those who
// may edit visits set any status (everyone else: start or put back their own).
router.patch("/:id/status", withId, validate(activityStatusBody), activityController.updateStatus);
router.delete("/:id", requirePermission("VISITS", "DELETE"), withId, activityController.remove);
// Only the activity's assignee may submit; the service enforces it.
router.post(
  "/:id/submissions",
  withId,
  validate(createSubmissionBody),
  submissionController.create,
);

module.exports = router;
