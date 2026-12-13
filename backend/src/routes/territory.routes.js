const express = require("express");
const { validate } = require("../middleware/validate");
const { requireModule } = require("../middleware/requireModule");
const { requirePermission } = require("../middleware/requirePermission");
const { MODULE_KEYS } = require("../constants/modules");
const controller = require("../controllers/territory.controller");
const { idParamsSchema, companyQuerySchema } = require("../validators/settings.schemas");
const schemas = require("../validators/territory.schemas");

// Branches (HQs) and areas, for companies with the Territory module on. Role access decides
// who may read and change them (by default: everyone reads, only admins change).
const router = express.Router();
router.use(requireModule(MODULE_KEYS.TERRITORY));
const view = requirePermission("TERRITORY", "VIEW");
const add = requirePermission("TERRITORY", "ADD");
const edit = requirePermission("TERRITORY", "EDIT");
const remove = requirePermission("TERRITORY", "DELETE");
const byId = validate(idParamsSchema, "params");
const companyQuery = validate(companyQuerySchema, "query");

router.get("/summary", view, companyQuery, controller.summary);

router.get("/branches", view, companyQuery, controller.listBranches);
router.post("/branches", add, validate(schemas.branchSchema), controller.createBranch);
router.put(
  "/branches/:id",
  edit,
  byId,
  validate(schemas.branchSchema),
  controller.updateBranch,
);
router.delete("/branches/:id", remove, byId, companyQuery, controller.deleteBranch);

router.get("/areas", view, validate(schemas.areaQuerySchema, "query"), controller.listAreas);
router.post("/areas", add, validate(schemas.areaSchema), controller.createArea);
router.put("/areas/:id", edit, byId, validate(schemas.areaSchema), controller.updateArea);
router.delete("/areas/:id", remove, byId, companyQuery, controller.deleteArea);

module.exports = router;
