const express = require("express");
const { authorize } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { requireModule } = require("../middleware/requireModule");
const { ROLES } = require("../constants/roles");
const { MODULE_KEYS } = require("../constants/modules");
const controller = require("../controllers/territory.controller");
const { idParamsSchema, companyQuerySchema } = require("../validators/settings.schemas");
const schemas = require("../validators/territory.schemas");

// Branches (HQs) and areas. Everyone signed in may read them; only admins change them.
// Only for companies with the Territory module on.
const router = express.Router();
router.use(requireModule(MODULE_KEYS.TERRITORY));
const admins = authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN);
const byId = validate(idParamsSchema, "params");
const companyQuery = validate(companyQuerySchema, "query");

router.get("/summary", companyQuery, controller.summary);

router.get("/branches", companyQuery, controller.listBranches);
router.post("/branches", admins, validate(schemas.branchSchema), controller.createBranch);
router.put(
  "/branches/:id",
  admins,
  byId,
  validate(schemas.branchSchema),
  controller.updateBranch,
);
router.delete("/branches/:id", admins, byId, companyQuery, controller.deleteBranch);

router.get("/areas", validate(schemas.areaQuerySchema, "query"), controller.listAreas);
router.post("/areas", admins, validate(schemas.areaSchema), controller.createArea);
router.put("/areas/:id", admins, byId, validate(schemas.areaSchema), controller.updateArea);
router.delete("/areas/:id", admins, byId, companyQuery, controller.deleteArea);

module.exports = router;
