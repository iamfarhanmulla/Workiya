// The reviewer's list of monthly plans: everyone in their scope (a manager's team, or the
// company for an admin), built in a few set-based queries, then filtered and paged in memory.
const tourPlanData = require("../repositories/tourPlanData.repository");
const extras = require("../repositories/tourProgramExtras.repository");
const { requireCompanyId } = require("./companyContext");
const { tourContext } = require("./tourContext");
const { peopleInScope, MODULE } = require("./tourAccess");
const { loadPrograms, loadOne } = require("./tourProgramLoad");
const { can } = require("./access");
const {
  monthOf, addMonths, deadlineOf, daysBetween, monthState, firstOf,
} = require("./tourCalendar");
const { ROLES } = require("../constants/roles");
const { TOUR_STATUSES: S } = require("../constants/tourRules");

const TABS = ["SUBMITTED", "APPROVED", "SENT_BACK", "DRAFT", "NOT_STARTED"];
const REMINDABLE = [S.NOT_STARTED, S.DRAFT, S.SENT_BACK];
const STATUS_ORDER = [S.SUBMITTED, S.SENT_BACK, S.DRAFT, S.NOT_STARTED, S.APPROVED];

function itemOf(person, program, { mayReview, open }) {
  const started = program.status !== S.NOT_STARTED;
  return {
    id: program.id,
    user: person.person,
    status: program.status,
    plannedDays: program.totals.plannedDays,
    workingDays: program.totals.workingDays,
    fieldDays: program.totals.fieldDays,
    plannedVisits: program.totals.plannedVisits,
    coveragePct: started ? program.coverage.pct : null,
    warningCount: started ? program.totals.warningCount : null,
    submittedAt: program.submittedAt,
    sentLate: program.sentLate,
    reviewedAt: program.reviewedAt,
    canReview: mayReview && program.status === S.SUBMITTED,
    canRemind: open && REMINDABLE.includes(program.status) && Boolean(person.email),
    meta: {
      name: String(person.name || "").toLowerCase(),
      branchId: person.branch_id,
      designationId: person.designation_id,
    },
  };
}

function filtered(items, query) {
  const search = query.search ? query.search.trim().toLowerCase() : "";
  return items.filter((i) => (!query.branchId || i.meta.branchId === query.branchId)
    && (!query.designationId || i.meta.designationId === query.designationId)
    && (!search || i.meta.name.includes(search))
    && (!query.onlyWarnings || (i.warningCount ?? 0) > 0));
}

function countsOf(items) {
  const counts = { ALL: items.length };
  TABS.forEach((tab) => {
    counts[tab] = items.filter((i) => i.status === tab).length;
  });
  return counts;
}

function kpisOf(items, counts) {
  const of = (status) => items.filter((i) => i.status === status);
  return {
    submitted: counts.SUBMITTED,
    submittedNoWarnings: of(S.SUBMITTED).filter((i) => i.warningCount === 0).length,
    approved: counts.APPROVED,
    approvedNames: of(S.APPROVED).map((i) => i.user.name),
    sentBack: counts.SENT_BACK,
    sentBackNames: of(S.SENT_BACK).map((i) => i.user.name),
    notSent: counts.DRAFT + counts.NOT_STARTED,
    drafts: counts.DRAFT,
    notStarted: counts.NOT_STARTED,
  };
}

function sorted(items) {
  return [...items].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)
    || String(a.submittedAt || "").localeCompare(String(b.submittedAt || ""))
    || a.meta.name.localeCompare(b.meta.name));
}

// A manager's own month, with the team's joint working days named on their plans.
async function ownOf(user, ctx, month) {
  if (user.roleCode !== ROLES.MANAGER) return null;
  const [person] = await tourPlanData.people(ctx.companyId, { userIds: [user.id] });
  if (!person) return null;
  const program = await loadOne(ctx, month, person, { id: user.id, isOwner: true });
  const joint = await extras.teamJointFor(ctx.companyId, firstOf(month), user.id);
  return {
    id: program.id,
    status: program.status,
    plannedDays: program.totals.plannedDays,
    workingDays: program.totals.workingDays,
    reviewer: program.reviewer,
    teamJointDays: joint.map((j) => ({ date: j.work_date, user: j.person })),
  };
}

async function list(user, query = {}) {
  const companyId = requireCompanyId(user, query.companyId);
  const ctx = await tourContext(companyId);
  const month = query.month || addMonths(monthOf(ctx.today), 1);
  const people = await peopleInScope(user, companyId);
  const mayReview = can(user, MODULE, "APPROVE");
  const programs = await loadPrograms(ctx, month, people, () => ({
    id: user.id, isOwner: false, mayReview,
  }));
  const open = monthState(month, ctx.today) === "OPEN";
  const items0 = people.map((p) => itemOf(p, programs.get(p.id), { mayReview, open }));
  const all = filtered(items0, query);
  const counts = countsOf(all);
  const tab = query.tab && query.tab !== "ALL" ? query.tab : null;
  const items = sorted(tab ? all.filter((i) => i.status === tab) : all);
  const page = query.page || 1;
  const pageSize = query.pageSize || 15;
  const deadline = deadlineOf(month, ctx.rules.sendByDay);
  return {
    month,
    deadline,
    daysLeft: daysBetween(ctx.today, deadline),
    teamSize: people.length,
    counts,
    kpis: kpisOf(all, counts),
    items: items.slice((page - 1) * pageSize, page * pageSize).map(({ meta, ...item }) => item),
    total: items.length,
    page,
    pageSize,
    own: await ownOf(user, ctx, month),
  };
}

module.exports = { list, itemOf, kpisOf };
