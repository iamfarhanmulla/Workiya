const express = require("express");
const { authorize } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { ROLES } = require("../constants/roles");
const controller = require("../controllers/setup.controller");
const { idParamsSchema, companyQuerySchema } = require("../validators/settings.schemas");
const schemas = require("../validators/setup.schemas");

// Company setup: industry, features, designations, client types and their categories.
// Every signed-in user may read them (forms need them); only admins may change them.
// The industry and the features are decided by WorKiya: only the SUPER_ADMIN changes them.
const router = express.Router();
const admins = authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN);
const superAdmin = authorize(ROLES.SUPER_ADMIN);
const byId = validate(idParamsSchema, "params");
const companyQuery = validate(companyQuerySchema, "query");

router.get("/", companyQuery, controller.getSetup);
router.put("/industry", superAdmin, validate(schemas.industrySchema), controller.applyIndustry);
router.put("/features", superAdmin, validate(schemas.featuresSchema), controller.saveFeatures);

router.get("/designations", companyQuery, controller.listDesignations);
router.post(
  "/designations",
  admins,
  validate(schemas.designationSchema),
  controller.createDesignation,
);
router.put(
  "/designations/order",
  admins,
  validate(schemas.reorderSchema),
  controller.reorderDesignations,
);
router.put(
  "/designations/:id",
  admins,
  byId,
  validate(schemas.designationSchema),
  controller.updateDesignation,
);
router.delete("/designations/:id", admins, byId, companyQuery, controller.deleteDesignation);

router.get("/client-types", companyQuery, controller.listClientTypes);
router.post(
  "/client-types",
  admins,
  validate(schemas.clientTypeSchema),
  controller.createClientType,
);
router.put(
  "/client-types/:id",
  admins,
  byId,
  validate(schemas.clientTypeSchema),
  controller.updateClientType,
);
router.delete("/client-types/:id", admins, byId, companyQuery, controller.deleteClientType);
router.post(
  "/client-types/:id/categories",
  admins,
  byId,
  validate(schemas.categorySchema),
  controller.createCategory,
);
router.put(
  "/categories/:id",
  admins,
  byId,
  validate(schemas.categorySchema),
  controller.updateCategory,
);
router.delete("/categories/:id", admins, byId, companyQuery, controller.deleteCategory);

module.exports = router;
