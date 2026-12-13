const express = require("express");
const { validate } = require("../middleware/validate");
const { requirePermission } = require("../middleware/requirePermission");
const submissionController = require("../controllers/submission.controller");
const { idParams } = require("../validators/activity.schemas");
const {
  listSubmissionsQuery, reviewSubmissionBody,
} = require("../validators/submission.schemas");

const router = express.Router();
const view = requirePermission("VISITS", "VIEW");
const withId = validate(idParams, "params");

router.get("/", view, validate(listSubmissionsQuery, "query"), submissionController.getAll);
router.get("/:id", view, withId, submissionController.getById);
router.patch(
  "/:id/review",
  requirePermission("VISITS", "APPROVE"),
  withId,
  validate(reviewSubmissionBody),
  submissionController.review,
);

module.exports = router;
