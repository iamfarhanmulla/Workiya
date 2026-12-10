const { z } = require("zod");
const { INDUSTRIES } = require("../constants/industryTemplates");

const positiveId = z.coerce.number().int().positive();
const name = (max) => z.string().trim().min(1, "Name is required.").max(max);
const visits = z.preprocess(
  (v) => (v === "" || v === undefined ? null : v),
  z.coerce.number().int().min(1).max(31)
    .nullable(),
);

const features = z.strictObject({
  territory: z.boolean().optional(),
  teamLevels: z.boolean().optional(),
  categories: z.boolean().optional(),
});

const industrySchema = z.object({
  companyId: positiveId.optional(),
  industry: z.enum(INDUSTRIES),
  features: features.optional(),
});

const featuresSchema = z.object({
  companyId: positiveId.optional(),
  features: features.refine((f) => Object.keys(f).length > 0, "Choose at least one feature."),
});

const designationSchema = z.object({
  companyId: positiveId.optional(),
  name: name(60),
  accessRole: z.enum(["MANAGER", "EMPLOYEE"]),
});

const reorderSchema = z.object({
  companyId: positiveId.optional(),
  ids: z.array(z.number().int().positive()).min(1).max(50),
});

const clientTypeSchema = z.object({
  companyId: positiveId.optional(),
  singular: name(50),
  plural: name(50),
  icon: z.string().trim().regex(/^[a-z0-9_]{1,40}$/, "Use a Material icon name.")
    .nullable()
    .optional(),
});

const categorySchema = z.object({
  companyId: positiveId.optional(),
  name: name(40),
  visitsPerMonth: visits.optional(),
  color: z.enum(["purple", "amber", "indigo", "teal", "green", "red", "slate"])
    .nullable()
    .optional(),
});

module.exports = {
  industrySchema,
  featuresSchema,
  designationSchema,
  reorderSchema,
  clientTypeSchema,
  categorySchema,
};
