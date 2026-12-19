const express = require("express");
const { validate } = require("../middleware/validate");
const { authorize } = require("../middleware/authorize");
const { requireModule } = require("../middleware/requireModule");
const { requirePermission } = require("../middleware/requirePermission");
const { MODULE_KEYS } = require("../constants/modules");
const { ROLES } = require("../constants/roles");
const controller = require("../controllers/workDay.controller");
const attendance = require("../controllers/attendance.controller");
const { idParams } = require("../validators/activity.schemas");
const schemas = require("../validators/workDay.schemas");
const clientChanges = require("../controllers/clientChange.controller");
const { visitBody } = require("../validators/clientChange.schemas");

const daily = (action) => requirePermission("DAILY_REPORTS", action);
const withId = validate(idParams, "params");

// Mounted at /days. Everyone's own day: start, end, fix and their own list. Reviewers (Role
// access DAILY_REPORTS.APPROVE): approve, send back, unlock. Services limit whose days each
// person reaches (own / team / company).
const dayRouter = express.Router();
dayRouter.use(requireModule(MODULE_KEYS.DAILY_REPORTS));
dayRouter.get("/today", daily("VIEW"), controller.getToday);
dayRouter.get("/companions", daily("VIEW"), controller.listCompanions);
dayRouter.get("/mine", daily("VIEW"), validate(schemas.myDaysQuery, "query"), controller.listMine);
dayRouter.get(
  "/team-today",
  daily("VIEW"),
  validate(schemas.teamTodayQuery, "query"),
  controller.teamToday,
);
dayRouter.get("/", daily("VIEW"), validate(schemas.listDaysQuery, "query"), controller.listDays);
dayRouter.post("/start", daily("ADD"), validate(schemas.startDayBody), controller.startDay);
// "Add a visit" during the day: one of the person's own clients, or one waiting for approval.
dayRouter.post("/visits", daily("ADD"), validate(visitBody), clientChanges.addVisit);
dayRouter.post(
  "/approve",
  daily("APPROVE"),
  validate(schemas.approveDaysBody),
  controller.approveDays,
);
dayRouter.get(
  "/:id",
  daily("VIEW"),
  withId,
  validate(schemas.companyQuery, "query"),
  controller.getDay,
);
dayRouter.post("/:id/end", daily("ADD"), withId, validate(schemas.endDayBody), controller.endDay);
dayRouter.patch("/:id", daily("EDIT"), withId, validate(schemas.editDayBody), controller.editDay);
dayRouter.post(
  "/:id/review",
  daily("APPROVE"),
  withId,
  validate(schemas.reviewDayBody),
  controller.reviewDay,
);
dayRouter.post(
  "/:id/unlock",
  daily("APPROVE"),
  withId,
  validate(schemas.companyBody),
  controller.unlockDay,
);

// Mounted at /attendance: worked out from daily reports, never punched.
const attendanceRouter = express.Router();
attendanceRouter.use(requireModule(MODULE_KEYS.ATTENDANCE));
attendanceRouter.use(requirePermission("ATTENDANCE", "VIEW"));
attendanceRouter.get(
  "/mine",
  validate(schemas.myAttendanceQuery, "query"),
  attendance.myMonth,
);
attendanceRouter.get("/", validate(schemas.attendanceQuery, "query"), attendance.teamMonth);

// Mounted at /day-rules: every signed-in person of the company reads them; only the Company
// Admin and the Super Admin change them.
const dayRulesRouter = express.Router();
dayRulesRouter.get("/", validate(schemas.companyQuery, "query"), attendance.getDayRules);
dayRulesRouter.put(
  "/",
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validate(schemas.dayRulesBody),
  attendance.saveDayRules,
);

module.exports = { dayRouter, attendanceRouter, dayRulesRouter };
