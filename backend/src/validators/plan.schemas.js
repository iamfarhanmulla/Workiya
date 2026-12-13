const { z } = require("zod");

const moduleKey = z.string().regex(/^[A-Z][A-Z_]{1,29}$/, "Unknown module.");

const planBody = z.object({
  name: z.string().trim().min(1, "Plan name is required.").max(60),
  description: z.string().trim().max(200).nullable()
    .optional(),
  pricePerUser: z.number().min(0).max(1000000).nullable()
    .optional(),
  userLimit: z.number().int().positive().max(1000000)
    .nullable()
    .optional(),
  modules: z.array(moduleKey).max(30),
  isActive: z.boolean().optional(),
});

const planIdParams = z.object({ id: z.coerce.number().int().positive() });

const companyModulesBody = z.object({
  modules: z.record(moduleKey, z.boolean())
    .refine((m) => Object.keys(m).length > 0, "Choose at least one module."),
});

const companyPlanBody = z.object({
  plan: z.string().trim().min(1, "Choose a plan.").max(30),
});

module.exports = {
  planBody, planIdParams, companyModulesBody, companyPlanBody,
};
