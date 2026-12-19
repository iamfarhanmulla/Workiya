const { z } = require("zod");
const { optionalQuery } = require("./activity.schemas");
const { accountUpdateSchema } = require("./account.schemas");
const {
  REQUEST_TYPES, REQUEST_STATUSES, SOURCES, APPROVERS, DECISIONS, FIELD_NAMES, LOCATION_KINDS,
  UNTAGGED_VISIT_MODES,
} = require("../constants/clientChanges");

// Client changes with approval, their rules and "Add a visit".

const positiveId = z.coerce.number().int().positive();
const id = z.number().int().positive();
const companyId = positiveId.optional();
const text = (max) => z.string().trim().max(max).nullable()
  .optional();
const fieldName = z.enum(FIELD_NAMES);

const companyQuery = z.object({ companyId: optionalQuery(positiveId) });

const rulesBody = z.object({
  rules: z.object({
    enabled: z.boolean(),
    allowAdd: z.boolean(),
    allowEdit: z.boolean(),
    allowRemove: z.boolean(),
    approver: z.enum(Object.values(APPROVERS)),
    managerChangesNeedApproval: z.boolean(),
    duplicateCheck: z.boolean(),
    removalReasons: z.array(z.string().trim().min(1).max(60)).min(1).max(20),
    allowTag: z.boolean().optional(),
    firstTagNeedsApproval: z.boolean().optional(),
    tagAccuracyM: z.number().int().min(5).max(500)
      .optional(),
    untaggedVisitMode: z.enum(Object.values(UNTAGGED_VISIT_MODES)).optional(),
    nearClientWarnM: z.number().int().min(0).max(500)
      .optional(),
  }),
  companyId,
});

const duplicatesBody = z.object({
  name: z.string().trim().max(200).optional(),
  phoneNumber: text(30),
  areaId: id.nullable().optional(),
  clientTypeId: id.nullable().optional(),
  excludeAccountId: id.nullable().optional(),
  companyId,
});

// The client fields a request may set: the client form's, without location and photo.
const fieldsSchema = accountUpdateSchema
  .omit({ latitude: true, longitude: true, photoUrl: true })
  .partial();

const createBody = z.object({
  type: z.enum(Object.values(REQUEST_TYPES)),
  accountId: id.optional(),
  fields: fieldsSchema.optional(),
  reason: text(500),
  removalReason: z.string().trim().max(60).optional(),
  duplicateOfAccountId: id.nullable().optional(),
  source: z.enum(Object.values(SOURCES)).optional(),
  visitNow: z.boolean().optional(),
  activityId: id.optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  accuracyM: z.number().min(0).max(100000).optional(),
  address: text(500),
  companyId,
}).superRefine((b, ctx) => {
  const missing = (path, message) => ctx.addIssue({ code: "custom", path, message });
  if (b.type !== REQUEST_TYPES.NEW && !b.accountId) missing(["accountId"], "Choose a client.");
  if (b.type === REQUEST_TYPES.LOCATION) {
    if (!b.activityId) missing(["activityId"], "Tag the location during a visit.");
    ["latitude", "longitude", "accuracyM"].filter((k) => b[k] === undefined)
      .forEach((k) => missing([k], "The phone's GPS location is needed."));
  }
  if (b.type === REQUEST_TYPES.NEW && !(b.fields && b.fields.name)) {
    missing(["fields", "name"], "Name is required.");
  }
  if (b.type === REQUEST_TYPES.EDIT && !b.reason) missing(["reason"], "Say why it changes.");
  if (b.type === REQUEST_TYPES.REMOVE && !b.removalReason) {
    missing(["removalReason"], "Choose a reason.");
  }
});

const paging = {
  page: optionalQuery(z.coerce.number().int().min(1)).default(1),
  pageSize: optionalQuery(z.coerce.number().int().min(1).max(200)).default(15),
  companyId: optionalQuery(positiveId),
};

const mineQuery = z.object({
  status: optionalQuery(z.enum(["ALL", ...Object.values(REQUEST_STATUSES)])).default("ALL"),
  ...paging,
});

const queueQuery = z.object({
  status: optionalQuery(z.enum(["PENDING", "DONE", "ALL", ...Object.values(REQUEST_STATUSES)]))
    .default("PENDING"),
  type: optionalQuery(z.enum(Object.values(REQUEST_TYPES))),
  kind: optionalQuery(z.enum(Object.values(LOCATION_KINDS))),
  userId: optionalQuery(positiveId),
  clientTypeId: optionalQuery(positiveId),
  areaId: optionalQuery(positiveId),
  duplicatesOnly: optionalQuery(z.enum(["true", "false"]).transform((v) => v === "true")),
  search: optionalQuery(z.string().trim().max(200)),
  ...paging,
});

const decideBody = z.object({
  decision: z.enum(Object.values(DECISIONS)),
  fields: z.array(fieldName).max(FIELD_NAMES.length).optional(),
  edits: z.object({
    categoryId: id.nullable().optional(),
    areaId: id.nullable().optional(),
    assignTo: id.optional(),
  }).optional(),
  mergeIntoAccountId: id.optional(),
  applyToExisting: z.array(fieldName).max(FIELD_NAMES.length).optional(),
  updateAddress: z.boolean().optional(),
  note: text(500),
  companyId,
}).refine((b) => b.decision !== DECISIONS.REJECT || Boolean(b.note), {
  path: ["note"], message: "Add a note saying why.",
}).refine((b) => b.decision !== DECISIONS.MERGE || Boolean(b.mergeIntoAccountId), {
  path: ["mergeIntoAccountId"], message: "Choose the existing client to keep.",
});

const approveBody = z.object({
  ids: z.array(id).min(1).max(100),
  companyId,
});

const visitBody = z.object({ accountId: id });

module.exports = {
  companyQuery,
  rulesBody,
  duplicatesBody,
  fieldsSchema,
  createBody,
  mineQuery,
  queueQuery,
  decideBody,
  approveBody,
  visitBody,
};
