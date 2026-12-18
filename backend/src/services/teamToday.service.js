const db = require("../config/db");
const teamTodayRepository = require("../repositories/teamToday.repository");
const { approvedDaysFor } = require("./tourProgramPlan");
const { dayContext } = require("./dayContext");
const { requireCompanyId } = require("./companyContext");
const { peopleScope, othersSql } = require("./dayAccess");
const { toRow, sortRows, kpisOf } = require("./teamTodayRows");

// GET /days/team-today: where the viewer's people are with their day (default today), and
// the APPROVED monthly plan of the date for each.
// query: { date?, branchId?, companyId? }.
async function teamToday(user, query) {
  const companyId = requireCompanyId(user, query.companyId);
  const ctx = await dayContext(companyId);
  const date = query.date || ctx.today;
  const params = {};
  const scopeSql = othersSql(peopleScope(user, companyId), "u.id", params);
  const rows = await teamTodayRepository.teamOnDate(params, {
    companyId, date, branchId: query.branchId, scopeSql,
  });
  const planDays = await approvedDaysFor(db, {
    companyId, userIds: rows.map((row) => row.user_id), dateFrom: date, dateTo: date,
  });
  const planOf = new Map(planDays.map((planDay) => [planDay.user_id, planDay]));
  const mapped = rows.map((row) => toRow(row, ctx, planOf.get(row.user_id) ?? null));
  return { date, kpis: kpisOf(mapped), rows: sortRows(mapped) };
}

module.exports = { teamToday };
