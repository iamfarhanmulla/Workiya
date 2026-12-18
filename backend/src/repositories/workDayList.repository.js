const db = require("../config/db");
const { likePattern, pagedList } = require("./activity.repository");
const {
  DAY_FROM, DAY_STATS, DAY_COLUMNS, FLAGGED,
} = require("./workDaySql");

// Lists of work days: a reviewer's tabs and a person's own month.

const TABS = Object.freeze({
  TO_REVIEW: "w.status = 'SUBMITTED'",
  SENT_BACK: "w.status = 'SENT_BACK'",
  APPROVED: "w.status = 'APPROVED'",
  NOT_SENT: "(w.status = 'AUTO_CLOSED'"
    + " OR (w.status = 'IN_PROGRESS' AND w.work_date < @today::date))",
  ALL: "TRUE",
});
const TAB_KEYS = Object.freeze(Object.keys(TABS));

const FILTERS = [
  ["dateFrom", "w.work_date >= @dateFrom::date"],
  ["dateTo", "w.work_date <= @dateTo::date"],
  ["branchId", "u.branch_id = @branchId"],
  ["dayTypeId", "w.day_type_id = @dayTypeId"],
];

const USER_NAME = "concat_ws(' ', u.display_name, u.first_name, u.last_name)";

// filters: { companyId, scopeSql (on w.user_id, its values already in params), today,
// farMeters, lateAfter, flagOffPlan?, dateFrom?, dateTo?, branchId?, dayTypeId?, flagged?,
// search? }.
function baseConditions(params, filters) {
  Object.assign(params, {
    companyId: filters.companyId,
    today: filters.today,
    farMeters: filters.farMeters,
    lateAfter: filters.lateAfter,
    flagOffPlan: filters.flagOffPlan ?? true,
  });
  const conditions = ["w.company_id = @companyId", "NOT w.is_deleted", filters.scopeSql];
  FILTERS.forEach(([name, condition]) => {
    if (filters[name] === undefined || filters[name] === null) return;
    Object.assign(params, { [name]: filters[name] });
    conditions.push(condition);
  });
  if (filters.flagged) conditions.push(FLAGGED);
  if (filters.search) {
    Object.assign(params, { search: likePattern(filters.search) });
    conditions.push(`${USER_NAME} ILIKE @search ESCAPE '\\'`);
  }
  return conditions;
}

// params: built by the caller with the scope values. Returns { total, rows, counts }.
async function listForReview(params, filters, paging) {
  const base = baseConditions(params, filters);
  const where = [...base, TABS[filters.tab]].join(" AND ");
  const countColumns = TAB_KEYS.map((key) => `count(*) FILTER (WHERE ${TABS[key]})::int`
    + ` AS "${key}"`).join(", ");
  const [page, counts] = await Promise.all([
    pagedList({
      from: DAY_FROM,
      extra: DAY_STATS,
      columns: DAY_COLUMNS,
      where,
      orderBy: "w.work_date DESC, u.first_name, u.last_name, w.id DESC",
    }, params, paging),
    db.query(`SELECT ${countColumns} ${DAY_FROM} WHERE ${base.join(" AND ")}`, params),
  ]);
  return { ...page, counts: counts.rows[0] };
}

// A person's own days, newest first: of one month (from / to), or all of them when from and to
// are not given.
async function listMine({
  companyId, userId, from = null, to = null, farMeters,
}, paging) {
  const params = { companyId, userId, farMeters };
  let where = "w.company_id = @companyId AND w.user_id = @userId AND NOT w.is_deleted";
  if (from && to) {
    Object.assign(params, { from, to });
    where += " AND w.work_date BETWEEN @from::date AND @to::date";
  }
  return pagedList({
    from: DAY_FROM,
    extra: DAY_STATS,
    columns: DAY_COLUMNS,
    where,
    orderBy: "w.work_date DESC, w.id DESC",
  }, params, paging);
}

module.exports = { listForReview, listMine, TAB_KEYS };
