const { z } = require("zod");
const { ACTIONS, SCOPES, CONFIGURABLE_ROLES } = require("../constants/permissions");

const role = z.enum(CONFIGURABLE_ROLES);

const roleQuery = z.object({ role });

const gridBody = z.object({
  role,
  modules: z.array(z.object({
    key: z.string().regex(/^[A-Z][A-Z_]{1,29}$/, "Unknown module."),
    actions: z.array(z.enum(Object.values(ACTIONS))).max(5),
    scope: z.enum(Object.values(SCOPES)).nullable().optional(),
  })).min(1).max(30),
});

const resetBody = z.object({ role });

const copyBody = z.object({ fromCompanyId: z.number().int().positive() });

const historyQuery = z.object({
  page: z.coerce.number().int().min(1).max(10000)
    .optional(),
});

module.exports = {
  roleQuery, gridBody, resetBody, copyBody, historyQuery,
};
