const { z } = require("zod");
const { optionalQuery } = require("./activity.schemas");
const { CHANGE_MODES, REASON_CODES, MAX_CLIENTS_PER_DAY } = require("../constants/tourRules");

// Monthly plans (tour programs) and their rules.

const positiveId = z.coerce.number().int().positive();
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM.");
const isoDate = z.iso.date();
const text = (max) => z.string().trim().max(max).nullable()
  .optional();
const ids = (max) => z.array(z.number().int().positive()).max(max).optional();
const companyId = positiveId.optional();

const dateParams = z.object({ date: isoDate });
const monthQuery = z.object({ month: optionalQuery(month) });
const companyQuery = z.object({ companyId: optionalQuery(positiveId) });
const monthBody = z.object({ month });

const dayFields = {
  dayTypeId: z.number().int().positive(),
  areaIds: ids(20),
  accountIds: ids(MAX_CLIENTS_PER_DAY),
  jointUserId: z.number().int().positive().nullable()
    .optional(),
};

const saveDayBody = z.object({ ...dayFields, note: text(300) });

const changeRequestBody = z.object({
  month,
  date: isoDate,
  ...dayFields,
  dayNote: text(300),
  reasonCode: z.enum(REASON_CODES),
  note: text(500),
  moveRemovedTo: isoDate.nullable().optional(),
}).refine((b) => b.reasonCode !== "OTHER" || (b.note && b.note.length > 0), {
  path: ["note"], message: "Say why the day changes.",
});

const TABS = ["ALL", "SUBMITTED", "APPROVED", "SENT_BACK", "DRAFT", "NOT_STARTED"];

const listQuery = z.object({
  month: optionalQuery(month),
  tab: optionalQuery(z.enum(TABS)).default("ALL"),
  branchId: optionalQuery(positiveId),
  designationId: optionalQuery(positiveId),
  search: optionalQuery(z.string().trim().max(200)),
  onlyWarnings: optionalQuery(z.enum(["true", "false"]).transform((v) => v === "true")),
  page: optionalQuery(z.coerce.number().int().min(1)).default(1),
  pageSize: optionalQuery(z.coerce.number().int().min(1).max(200)).default(15),
  companyId: optionalQuery(positiveId),
});

const reviewBody = z.object({
  decision: z.enum(["APPROVE", "SEND_BACK"]),
  note: text(500),
  companyId,
}).refine((b) => b.decision !== "SEND_BACK" || (b.note && b.note.length > 0), {
  path: ["note"], message: "Add a note saying what to fix.",
});

const approveBody = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(100),
  companyId,
});

const commentBody = z.object({
  date: isoDate,
  body: z.string().trim().min(1).max(500),
  companyId,
});

const remindBody = z.object({
  month,
  userIds: z.array(z.number().int().positive()).min(1).max(500),
  companyId,
});

const changeListQuery = z.object({
  month: optionalQuery(month),
  status: optionalQuery(z.enum(["PENDING", "ALL"])).default("PENDING"),
  companyId: optionalQuery(positiveId),
});

const decideBody = z.object({
  decision: z.enum(["APPROVE", "DECLINE"]),
  note: text(500),
  companyId,
});

const rules = z.object({
  approvalRequired: z.boolean(),
  sendByDay: z.number().int().min(1).max(28),
  changeMode: z.enum(Object.values(CHANGE_MODES)),
  createPlannedVisits: z.boolean(),
  jointOnManagerPlan: z.boolean(),
  autoFillMaxAreas: z.number().int().min(1).max(5),
  maxVisitsPerDay: z.number().int().min(1).max(50),
  minVisitsPerDay: z.number().int().min(0).max(50),
  minFieldDays: z.number().int().min(0).max(31),
  minCoveragePct: z.number().int().min(0).max(100),
  topCategoryIds: z.array(z.number().int().positive()).max(100),
  flagOffPlan: z.boolean(),
  farAreaKm: z.number().min(1).max(500).transform((v) => Math.round(v * 10) / 10),
  activityTypeId: z.number().int().positive().nullable(),
}).refine((r) => r.minVisitsPerDay <= r.maxVisitsPerDay, {
  path: ["minVisitsPerDay"], message: "Cannot be more than the most visits a day.",
});

const rulesBody = z.object({ rules, companyId });

module.exports = {
  dateParams,
  monthQuery,
  companyQuery,
  monthBody,
  saveDayBody,
  changeRequestBody,
  listQuery,
  reviewBody,
  approveBody,
  commentBody,
  remindBody,
  changeListQuery,
  decideBody,
  rulesBody,
};
