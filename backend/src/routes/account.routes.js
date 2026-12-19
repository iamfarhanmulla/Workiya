const express = require("express");
const { authorize } = require("../middleware/authorize");
const { validate } = require("../middleware/validate");
const { requirePermission } = require("../middleware/requirePermission");
const { requireModule } = require("../middleware/requireModule");
const { requireDirectClientEdit: direct } = require("../middleware/requireDirectClientEdit");
const { ROLES } = require("../constants/roles");
const { MODULE_KEYS } = require("../constants/modules");
const controller = require("../controllers/account.controller");
const schemas = require("../validators/account.schemas");

const router = express.Router();

// Role access: what a Manager / Employee may do with clients (services apply whose data).
// direct: a Manager whose changes need approval sends a client change request instead.
const view = requirePermission("CLIENTS", "VIEW");
const add = requirePermission("CLIENTS", "ADD");
const edit = requirePermission("CLIENTS", "EDIT");
const remove = requirePermission("CLIENTS", "DELETE");
const idParams = validate(schemas.idParamsSchema, "params");

router.get("/", view, validate(schemas.accountListQuerySchema, "query"), controller.list);
// Client import (admins): missing HQs / areas first, then rows in batches.
const admins = authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN);
const excelImport = requireModule(MODULE_KEYS.EXCEL_IMPORT);
router.post(
  "/import/areas",
  admins,
  excelImport,
  validate(schemas.importAreasSchema),
  controller.importAreas,
);
router.post(
  "/import",
  admins,
  excelImport,
  validate(schemas.clientImportSchema),
  controller.importClients,
);
router.get(
  "/type-counts",
  view,
  validate(schemas.accountListQuerySchema, "query"),
  controller.typeCounts,
);
router.post("/", add, direct, validate(schemas.accountCreateSchema), controller.create);

// Static path first, so "assignments" is never read as an account id.
router.post(
  "/assignments/transfer",
  edit,
  validate(schemas.assignmentTransferSchema),
  controller.transferAssignments,
);

router.get("/:id", view, idParams, controller.getById);
router.put(
  "/:id",
  edit,
  direct,
  idParams,
  validate(schemas.accountUpdateSchema),
  controller.update,
);
router.patch(
  "/:id/status",
  edit,
  direct,
  idParams,
  validate(schemas.accountStatusSchema),
  controller.setStatus,
);
router.delete("/:id", remove, direct, idParams, controller.remove);

router.get("/:id/assignments", edit, idParams, controller.listAssignments);
router.put(
  "/:id/assignments",
  edit,
  idParams,
  validate(schemas.accountAssignmentsSchema),
  controller.replaceAssignments,
);

module.exports = router;
