// The Super Admin's page for one company: its row (plan, admin, health), numbers, people per
// role, places left on the plan and a setup checklist.
const companies = require("../repositories/company.repository");
const companyModuleService = require("./companyModule.service");
const { attentionOf, statusOf } = require("./companyHealth");
const AppError = require("../utils/AppError");
const { ERROR_CODES } = require("../constants/errorCodes");
const { OPTIONAL_KEYS } = require("../constants/modules");

// The steps a new company goes through, in order.
function checklist(row, counts) {
  return [
    { key: "ADMIN_JOINED", done: row.AdminState === "ACTIVE" },
    { key: "INDUSTRY_SET", done: Boolean(row.Industry) },
    { key: "PEOPLE_ADDED", done: counts.managers + counts.employees > 0 },
    { key: "CLIENTS_ADDED", done: counts.clients > 0 },
    { key: "FIRST_VISIT", done: counts.visitsDone > 0 },
  ];
}

async function overview(id) {
  const row = await companies.findWithHealth(id);
  if (!row) throw new AppError(404, ERROR_CODES.NOT_FOUND, "Company not found.");
  const [counts, enabled] = await Promise.all([
    companies.pageCounts(id), companyModuleService.enabledKeys(id),
  ]);
  const limit = row.UserLimit ?? null;
  return {
    company: {
      ...row,
      Modules: OPTIONAL_KEYS.filter((key) => enabled.includes(key)),
      Attention: attentionOf(row),
      Health: statusOf(row),
    },
    stats: {
      people: row.SeatCount,
      clients: counts.clients,
      visitsThisMonth: counts.visitsThisMonth,
      lastSignInAt: row.LastSignInAt ?? null,
    },
    roles: { admins: counts.admins, managers: counts.managers, employees: counts.employees },
    seats: {
      used: row.SeatCount, limit, left: limit === null ? null : Math.max(0, limit - row.SeatCount),
    },
    checklist: checklist(row, counts),
  };
}

module.exports = { overview };
