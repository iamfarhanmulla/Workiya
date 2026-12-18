const express = require("express");
const { validate } = require("../middleware/validate");
const { authorize } = require("../middleware/authorize");
const { requireModule } = require("../middleware/requireModule");
const { requirePermission } = require("../middleware/requirePermission");
const { MODULE_KEYS } = require("../constants/modules");
const { ROLES } = require("../constants/roles");
const controller = require("../controllers/tourProgram.controller");
const { idParams } = require("../validators/activity.schemas");
const schemas = require("../validators/tourProgram.schemas");

const tour = (action) => requirePermission("TOUR_PROGRAMS", action);
const withId = validate(idParams, "params");
const withDate = validate(schemas.dateParams, "params");

// Mounted at /tour-programs. The planner's own month (Role access TOUR_PROGRAMS ADD / EDIT) and
// the reviewers' screens (APPROVE). Services limit whose plans each person reaches.
const tourRouter = express.Router();
tourRouter.use(requireModule(MODULE_KEYS.TOUR_PROGRAMS));

tourRouter.get("/mine", tour("VIEW"), validate(schemas.monthQuery, "query"), controller.getMine);
tourRouter.get(
  "/mine/clients",
  tour("VIEW"),
  validate(schemas.monthQuery, "query"),
  controller.getMyClients,
);
tourRouter.put(
  "/mine/days/:date",
  tour("EDIT"),
  withDate,
  validate(schemas.saveDayBody),
  controller.saveDay,
);
tourRouter.delete("/mine/days/:date", tour("EDIT"), withDate, controller.clearDay);
tourRouter.post("/mine/copy-last", tour("ADD"), validate(schemas.monthBody), controller.copyLast);
tourRouter.post("/mine/auto-fill", tour("ADD"), validate(schemas.monthBody), controller.autoFill);
tourRouter.post("/mine/send", tour("ADD"), validate(schemas.monthBody), controller.send);
tourRouter.post("/mine/withdraw", tour("ADD"), validate(schemas.monthBody), controller.withdraw);
tourRouter.post(
  "/mine/change-requests",
  tour("EDIT"),
  validate(schemas.changeRequestBody),
  controller.requestChange,
);

tourRouter.get(
  "/change-requests",
  tour("APPROVE"),
  validate(schemas.changeListQuery, "query"),
  controller.listChanges,
);
tourRouter.delete("/change-requests/:id", tour("EDIT"), withId, controller.cancelChange);
tourRouter.post(
  "/change-requests/:id/decide",
  tour("APPROVE"),
  withId,
  validate(schemas.decideBody),
  controller.decideChange,
);
tourRouter.delete(
  "/comments/:id",
  tour("APPROVE"),
  withId,
  validate(schemas.companyQuery, "query"),
  controller.deleteComment,
);
tourRouter.post("/approve", tour("APPROVE"), validate(schemas.approveBody), controller.approveMany);
tourRouter.post("/remind", tour("APPROVE"), validate(schemas.remindBody), controller.remind);
tourRouter.get("/", tour("APPROVE"), validate(schemas.listQuery, "query"), controller.list);
tourRouter.get(
  "/:id",
  tour("VIEW"),
  withId,
  validate(schemas.companyQuery, "query"),
  controller.getOne,
);
tourRouter.post(
  "/:id/review",
  tour("APPROVE"),
  withId,
  validate(schemas.reviewBody),
  controller.review,
);
tourRouter.post(
  "/:id/comments",
  tour("APPROVE"),
  withId,
  validate(schemas.commentBody),
  controller.addComment,
);

// Mounted at /tour-program-rules: every signed-in person of the company reads them; only the
// Company Admin and the Super Admin change them.
const tourRulesRouter = express.Router();
tourRulesRouter.get("/", validate(schemas.companyQuery, "query"), controller.getRules);
tourRulesRouter.put(
  "/",
  authorize(ROLES.SUPER_ADMIN, ROLES.ADMIN),
  validate(schemas.rulesBody),
  controller.saveRules,
);

module.exports = { tourRouter, tourRulesRouter };
