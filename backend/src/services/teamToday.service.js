const teamTodayRepository = require("../repositories/teamToday.repository");
const { dayContext } = require("./dayContext");
const { requireCompanyId } = require("./companyContext");
const { peopleScope, othersSql } = require("./dayAccess");
const { toRow, sortRows, kpisOf } = require("./teamTodayRows");

// GET /days/team-today: where the viewer's people are with their day (default today).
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
  const mapped = rows.map((row) => toRow(row, ctx));
  return { date, kpis: kpisOf(mapped), rows: sortRows(mapped) };
}

module.exports = { teamToday };
