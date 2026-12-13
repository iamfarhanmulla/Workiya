const express = require("express");

const router = express.Router();
const { authorize } = require("../middleware/authorize");
const { requirePermission } = require("../middleware/requirePermission");
const { ROLES } = require("../constants/roles");
const {
  getAll, getById, create, update, toggleStatus, remove, getManagersList,
} = require("../controllers/employee.controller");

// Role access (People): a Manager's employees are their team's unless the company says the
// whole company. Adding with a temporary password stays Company Admin only (managers invite).
const view = requirePermission("PEOPLE", "VIEW");
const edit = requirePermission("PEOPLE", "EDIT");
const admins = authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN);

router.get("/managers-list", view, getManagersList);
router.get("/", view, getAll);
router.get("/:id", view, getById);
router.post("/", admins, create);
router.put("/:id", edit, update);
router.patch("/:id/status", edit, toggleStatus);
router.delete("/:id", requirePermission("PEOPLE", "DELETE"), remove);

module.exports = router;
