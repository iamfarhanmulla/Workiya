const { z } = require("zod");
const { optionalQuery } = require("./activity.schemas");
const { MAX_COMPANIONS, REVIEWERS, COUNTS_AS } = require("../constants/dayRules");

// Daily reports (work days), attendance and their rules.

const positiveId = z.coerce.number().int().positive();
const latitude = z.number().min(-90).max(90).nullable()
  .optional();
const longitude = z.number().min(-180).max(180).nullable()
  .optional();
const text = (max) => z.string().trim().max(max).nullable()
  .optional();
const ids = (max) => z.array(z.number().int().positive()).max(max).optional();
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM.");
const isoDate = z.iso.date();
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM (24 hours).");

function bothOrNeither(body, ctx) {
  const hasLat = body.latitude !== undefined && body.latitude !== null;
  const hasLon = body.longitude !== undefined && body.longitude !== null;
  if (hasLat !== hasLon) {
    ctx.addIssue({
      code: "custom", path: ["latitude"], message: "Send latitude and longitude together.",
    });
  }
}

// Accuracy in metres. Desktop browsers place by IP and can report hundreds of km: a very
// large value is kept as the largest one stored, not refused (the place is still useful).
const MAX_ACCURACY_M = 100000;
const clampAccuracy = (value) => (typeof value === "number" && Number.isFinite(value)
  ? Math.min(Math.round(value), MAX_ACCURACY_M) : value);

const place = {
  latitude,
  longitude,
  accuracyM: z.preprocess(clampAccuracy, z.number().int().min(0).max(MAX_ACCURACY_M)
    .nullable()
    .optional()),
  address: text(300),
};

const startDayBody = z.object({
  dayTypeId: z.number().int().positive(),
  travelModeId: z.number().int().positive().nullable()
    .optional(),
  companionIds: ids(MAX_COMPANIONS),
  ...place,
  meetingNote: text(300),
  leaveReason: text(100),
  note: text(500),
}).superRefine(bothOrNeither);

const report = {
  kmReported: z.number().min(0).max(5000).nullable()
    .optional(),
  areaIds: ids(50),
  stay: z.enum(["HQ", "OUTSTATION"]).nullable().optional(),
  highlight: text(500),
  // Why visits of the day were not in the approved monthly plan.
  offPlanReason: text(300),
  missedReasons: z.array(z.object({
    activityId: z.number().int().positive(),
    reason: z.string().trim().min(1).max(200),
  })).max(200).optional(),
};

const endDayBody = z.object({ ...place, ...report }).superRefine(bothOrNeither);

const editDayBody = z.object(report);

const reviewDayBody = z.object({
  decision: z.enum(["APPROVE", "SEND_BACK"]),
  note: text(500),
  companyId: positiveId.optional(),
}).refine((body) => body.decision !== "SEND_BACK" || (body.note && body.note.length > 0), {
  path: ["note"], message: "Add a note saying what to fix.",
});

const approveDaysBody = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(100),
  companyId: positiveId.optional(),
});

const companyBody = z.object({ companyId: positiveId.optional() });

const pagingQuery = {
  page: optionalQuery(z.coerce.number().int().min(1)).default(1),
  pageSize: optionalQuery(z.coerce.number().int().min(1).max(200)).default(15),
};

const TABS = ["TO_REVIEW", "SENT_BACK", "APPROVED", "NOT_SENT", "ALL"];

const listDaysQuery = z.object({
  ...pagingQuery,
  tab: optionalQuery(z.enum(TABS)).default("TO_REVIEW"),
  dateFrom: optionalQuery(isoDate),
  dateTo: optionalQuery(isoDate),
  branchId: optionalQuery(positiveId),
  dayTypeId: optionalQuery(positiveId),
  flagged: optionalQuery(z.enum(["true", "false"]).transform((v) => v === "true")),
  search: optionalQuery(z.string().trim().max(200)),
  companyId: optionalQuery(positiveId),
});

const myDaysQuery = z.object({ ...pagingQuery, month: optionalQuery(month) });

const companyQuery = z.object({ companyId: optionalQuery(positiveId) });

const teamTodayQuery = z.object({
  date: optionalQuery(isoDate),
  branchId: optionalQuery(positiveId),
  companyId: optionalQuery(positiveId),
});

const attendanceQuery = z.object({
  month: optionalQuery(month),
  branchId: optionalQuery(positiveId),
  companyId: optionalQuery(positiveId),
});

const myAttendanceQuery = z.object({ month: optionalQuery(month) });

const rules = z.object({
  weekOff: z.array(z.number().int().min(0).max(6)).max(6)
    .transform((days) => [...new Set(days)].sort()),
  lateAfter: hhmm,
  fullDayMinutes: z.number().int().min(0).max(1440),
  halfDayMinutes: z.number().int().min(0).max(1440),
  autoCloseAt: hhmm,
  sendWithinDays: z.number().int().min(0).max(31),
  editAfterSend: z.boolean(),
  finishYesterdayFirst: z.boolean(),
  locationRequired: z.boolean(),
  farVisitMeters: z.number().int().min(10).max(100000),
  kmAuto: z.boolean(),
  reviewer: z.enum(REVIEWERS),
}).refine((r) => r.halfDayMinutes <= r.fullDayMinutes, {
  path: ["halfDayMinutes"], message: "A half day cannot be longer than a full day.",
});

// Leave and holiday day types never need location or visits (they are sent when started).
function awayTypeRules(type) {
  if (type.countsAs === COUNTS_AS.PRESENT) return type;
  return { ...type, visitsExpected: false, locationNeeded: false };
}

const dayRulesBody = z.object({
  rules,
  dayTypes: z.array(z.object({
    id: z.number().int().positive().optional(),
    name: z.string().trim().min(1).max(60),
    icon: z.string().regex(/^[a-z0-9_]+$/).max(40).nullable()
      .optional(),
    countsAs: z.enum(Object.values(COUNTS_AS)),
    visitsExpected: z.boolean(),
    locationNeeded: z.boolean(),
    shownToReps: z.boolean(),
    sortOrder: z.number().int().min(0).max(1000),
  }).transform(awayTypeRules)).min(1)
    .max(30),
  travelModes: z.array(z.object({
    id: z.number().int().positive().optional(),
    name: z.string().trim().min(1).max(40),
    sortOrder: z.number().int().min(0).max(1000),
  })).max(20),
  companyId: positiveId.optional(),
});

module.exports = {
  MAX_ACCURACY_M,
  startDayBody,
  endDayBody,
  editDayBody,
  reviewDayBody,
  approveDaysBody,
  companyBody,
  listDaysQuery,
  myDaysQuery,
  companyQuery,
  teamTodayQuery,
  attendanceQuery,
  myAttendanceQuery,
  dayRulesBody,
};
