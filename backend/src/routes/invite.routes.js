const express = require("express");
const { z } = require("zod");
const controller = require("../controllers/invite.controller");
const { authorize } = require("../middleware/authorize");
const { requirePermission } = require("../middleware/requirePermission");
const { validate } = require("../middleware/validate");
const { requireModule } = require("../middleware/requireModule");
const { ROLES } = require("../constants/roles");
const { MODULE_KEYS } = require("../constants/modules");
const { MAX_ROWS, CHUNK_ROWS } = require("../services/importRules");

const optionalText = (max) => z.string().trim().max(max).optional()
  .transform((value) => value || undefined);

const inviteSchema = z.object({
  role: z.enum([ROLES.ADMIN, ROLES.MANAGER, ROLES.EMPLOYEE]),
  email: z.string().trim().max(320).pipe(z.email()),
  firstName: z.string().trim().min(1, "First name is required.").max(100),
  lastName: optionalText(100),
  phoneNumber: optionalText(30),
  // Empty or missing: an employee who reports directly to the admin.
  managerId: z.coerce.number().int().positive().nullable()
    .optional()
    .or(z.literal("").transform(() => null)),
  // Only a SUPER_ADMIN picks the company; everyone else invites into their own.
  companyId: z.coerce.number().int().positive().optional()
    .or(z.literal("").transform(() => undefined)),
});

// A row as read from the file; importRules turns it into a problem message when it is wrong.
const cell = z.union([z.string(), z.number()]).optional()
  .transform((value) => (value === undefined ? "" : String(value)))
  .pipe(z.string().max(400));
const importRow = z.object({
  row: z.coerce.number().int().positive(),
  firstName: cell,
  lastName: cell,
  email: cell,
  phone: cell,
  role: cell,
  managerEmail: cell,
  designation: cell,
  hq: cell,
});
const companyField = z.coerce.number().int().positive().optional()
  .or(z.literal("").transform(() => undefined));
const checkSchema = z.object({
  companyId: companyField,
  rows: z.array(importRow).min(1).max(MAX_ROWS),
});
const importSchema = z.object({
  companyId: companyField,
  access: z.enum(["INVITE", "PASSWORDS"]),
  rows: z.array(importRow).min(1).max(CHUNK_ROWS),
});

const idParams = validate(z.object({ id: z.coerce.number().int().positive() }), "params");

const router = express.Router();

// Admins invite managers and employees; managers invite employees into their own team, when
// Role access lets them add people (the service keeps a manager to employees in their team).
const invite = requirePermission("PEOPLE", "ADD");

router.post("/", invite, validate(inviteSchema), controller.create);

// Importing people and sending saved invites: admins only.
const admins = authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN);
const excelImport = requireModule(MODULE_KEYS.EXCEL_IMPORT);
router.post("/import/check", admins, excelImport, validate(checkSchema), controller.checkImport);
router.post("/import", admins, excelImport, validate(importSchema), controller.importPeople);
router.post("/send-pending", admins, controller.sendPending);
router.post("/:id/resend", invite, idParams, controller.resend);
router.delete("/:id", invite, idParams, controller.cancel);

module.exports = router;
