const { z } = require("zod");

const positiveId = z.coerce.number().int().positive();
const optionalText = (max) => z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  z.string().trim().max(max).nullable()
    .optional(),
);

const branchSchema = z.object({
  companyId: positiveId.optional(),
  name: z.string().trim().min(1, "Name is required.").max(100),
  state: optionalText(100),
  isActive: z.boolean().optional(),
});

const areaSchema = z.object({
  companyId: positiveId.optional(),
  branchId: z.number().int().positive(),
  name: z.string().trim().min(1, "Name is required.").max(100),
  areaType: z.enum(["LOCAL", "DAY_TRIP", "OVERNIGHT"]).default("LOCAL"),
  distanceKm: z.preprocess(
    (v) => (v === "" || v === undefined ? null : v),
    z.coerce.number().min(0).max(5000)
      .nullable(),
  ).optional(),
  isActive: z.boolean().optional(),
  userIds: z.array(z.number().int().positive()).max(50).optional(),
});

const areaQuerySchema = z.object({
  companyId: positiveId.optional(),
  branchId: positiveId.optional(),
});

module.exports = { branchSchema, areaSchema, areaQuerySchema };
