const authRoutes = require("./auth.routes");
const companyRoutes = require("./company.routes");
const userRoutes = require("./user.routes");
const managerRoutes = require("./manager.routes");
const employeeRoutes = require("./employee.routes");
const settingsRoutes = require("./settings.routes");
const accountRoutes = require("./account.routes");
const activityRoutes = require("./activity.routes");
const submissionRoutes = require("./submission.routes");
const inviteRoutes = require("./invite.routes");
const setupRoutes = require("./setup.routes");
const territoryRoutes = require("./territory.routes");
const teamRoutes = require("./team.routes");
const planRoutes = require("./plan.routes");
const auditLogRoutes = require("./auditLog.routes");
const platformRoutes = require("./platform.routes");
const systemRoutes = require("./system.routes");
const announcementRoutes = require("./announcement.routes");
const { visitPlanRouter, reportRouter, jobRouter } = require("./visitPlan.routes");
const { dayRouter, attendanceRouter, dayRulesRouter } = require("./workDay.routes");
const { tourRouter, tourRulesRouter } = require("./tourProgram.routes");
const clientChangeRoutes = require("./clientChange.routes");

// Where each router lives under /api/v1. index.js mounts these and the API docs read them,
// so a new router added here is documented automatically. `tag` groups it in the docs.
const PUBLIC_MOUNTS = Object.freeze([
  { prefix: "/auth", router: authRoutes, tag: "Auth" },
  // Cron jobs authenticate with the CRON_SECRET bearer token, not a login cookie.
  { prefix: "/jobs", router: jobRouter, tag: "Jobs" },
]);

// Mounted after `authenticate`: every route here needs a signed-in user.
const PRIVATE_MOUNTS = Object.freeze([
  { prefix: "/companies", router: companyRoutes, tag: "Companies" },
  { prefix: "/plans", router: planRoutes, tag: "Plans" },
  { prefix: "/audit-logs", router: auditLogRoutes, tag: "Audit log" },
  { prefix: "/platform", router: platformRoutes, tag: "Platform" },
  { prefix: "/system", router: systemRoutes, tag: "System" },
  { prefix: "/announcements", router: announcementRoutes, tag: "Announcements" },
  { prefix: "/users", router: userRoutes, tag: "Users" },
  { prefix: "/managers", router: managerRoutes, tag: "Managers" },
  { prefix: "/employees", router: employeeRoutes, tag: "Employees" },
  { prefix: "/invites", router: inviteRoutes, tag: "Invites" },
  { prefix: "/settings", router: settingsRoutes, tag: "Settings" },
  { prefix: "/setup", router: setupRoutes, tag: "Company setup" },
  { prefix: "/territory", router: territoryRoutes, tag: "Territory" },
  { prefix: "/team", router: teamRoutes, tag: "Team" },
  { prefix: "/accounts", router: accountRoutes, tag: "Accounts" },
  { prefix: "/client-changes", router: clientChangeRoutes, tag: "Client changes" },
  { prefix: "/activities", router: activityRoutes, tag: "Activities" },
  { prefix: "/submissions", router: submissionRoutes, tag: "Submissions" },
  { prefix: "/visit-plans", router: visitPlanRouter, tag: "Visit plans" },
  { prefix: "/reports", router: reportRouter, tag: "Reports" },
  { prefix: "/days", router: dayRouter, tag: "Daily reports" },
  { prefix: "/attendance", router: attendanceRouter, tag: "Attendance" },
  { prefix: "/day-rules", router: dayRulesRouter, tag: "Daily report rules" },
  { prefix: "/tour-programs", router: tourRouter, tag: "Monthly plans" },
  { prefix: "/tour-program-rules", router: tourRulesRouter, tag: "Monthly plan rules" },
]);

module.exports = { PUBLIC_MOUNTS, PRIVATE_MOUNTS };
