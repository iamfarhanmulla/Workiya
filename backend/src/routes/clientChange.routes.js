const express = require("express");
const { validate } = require("../middleware/validate");
const { authorize } = require("../middleware/authorize");
const { requirePermission } = require("../middleware/requirePermission");
const { ROLES } = require("../constants/roles");
const controller = require("../controllers/clientChange.controller");
const { idParams } = require("../validators/activity.schemas");
const schemas = require("../validators/clientChange.schemas");

const changes = (action) => requirePermission("CLIENT_CHANGES", action);
const withId = validate(idParams, "params");
const withCompany = validate(schemas.companyQuery, "query");

// Mounted at /client-changes. Asking (Role access CLIENT_CHANGES ADD), one's own requests
// (VIEW) and the approvers' screens (APPROVE). Services apply the company's rules and whose
// requests each person decides. Static paths come before "/:id".
const router = express.Router();

router.get("/rules", withCompany, controller.getRules);
router.put(
  "/rules",
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validate(schemas.rulesBody),
  controller.saveRules,
);
router.post(
  "/check-duplicates",
  changes("VIEW"),
  validate(schemas.duplicatesBody),
  controller.checkDuplicates,
);
router.get("/mine", changes("VIEW"), validate(schemas.mineQuery, "query"), controller.listMine);
router.get("/count", changes("APPROVE"), withCompany, controller.count);
router.post("/approve", changes("APPROVE"), validate(schemas.approveBody), controller.approveMany);
router.get("/", changes("APPROVE"), validate(schemas.queueQuery, "query"), controller.list);
router.post("/", changes("ADD"), validate(schemas.createBody), controller.create);
router.get("/:id", changes("VIEW"), withId, withCompany, controller.getOne);
router.post("/:id/withdraw", changes("ADD"), withId, controller.withdraw);
router.post(
  "/:id/decide",
  changes("APPROVE"),
  withId,
  validate(schemas.decideBody),
  controller.decide,
);

module.exports = router;
