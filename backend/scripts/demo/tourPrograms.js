const { addDays } = require("./visits");
const { buildNextMonth, changeRequestsFor, nextMonthOf } = require("./tourProgramsNext");

// Builds the demo monthly plans (tour programs) of one company:
// - this month: an APPROVED plan for every rep made from their planned visits (one field day
//   per date with visits; the visits are linked to the plan day when written);
// - next month: plans made with the product's auto-fill in a mix of statuses
//   (tourProgramsNext.js);
// - two PENDING change requests on this month's approved plans, a few joint working days with
//   the manager, and the events of each plan.
// Times are { date: 'YYYY-MM-DD', minutes } in the company's time zone (never after now when
// written). Pure and seeded by the caller's dice.

// Rules the demo writes when the company has none: the demo reps plan 4-6 visits a day.
const DEMO_RULES = Object.freeze({ minVisitsPerDay: 4 });
const JOINT_CHANCE = 0.5;

const firstOfMonth = (month) => `${month}-01`;
const at = (date, minutes) => ({ date, minutes });

// One day per date with the rep's planned (not extra) visits of the month, clients in visit
// order, each client once a day.
function daysFromVisits(plan, rep, month) {
  const byDate = new Map();
  plan.visits
    .filter((v) => v.repKey === rep.key && !v.extra && v.date.slice(0, 7) === month)
    .sort((a, b) => a.date.localeCompare(b.date) || a.slot - b.slot)
    .forEach((v) => {
      const keys = byDate.get(v.date) || [];
      if (!keys.includes(v.clientKey)) keys.push(v.clientKey);
      byDate.set(v.date, keys);
    });
  return [...byDate].map(([date, clientKeys]) => ({ date, clientKeys, jointKey: null }));
}

// Joint working with the manager on one of the days, about every second plan.
function addJointDay(dice, days, rep) {
  if (!rep.managerKey || days.length === 0 || !dice.chance(JOINT_CHANCE)) return days;
  const index = dice.int(0, days.length - 1);
  return days.map((d, i) => (i === index ? { ...d, jointKey: rep.managerKey } : d));
}

// This month's APPROVED plan of a rep: made around the 19th of last month, sent between the
// 23rd and the 28th (some after the deadline), approved the next day.
function currentProgram(dice, ctx, plan, rep) {
  const month = ctx.today.slice(0, 7);
  const first = firstOfMonth(month);
  const created = at(addDays(first, -dice.int(11, 13)), dice.int(600, 1000));
  const submitted = at(addDays(first, -dice.int(4, 9)), dice.int(600, 1100));
  const reviewed = at(addDays(submitted.date, 1), dice.int(600, 1000));
  const by = rep.managerKey;
  return {
    repKey: rep.key,
    month,
    status: "APPROVED",
    linkVisits: true,
    createVisits: false,
    created,
    submitted,
    opened: reviewed,
    reviewed,
    reviewedByKey: by,
    reviewNote: null,
    days: addJointDay(dice, daysFromVisits(plan, rep, month), rep),
    comments: [],
    events: [
      { event: "CREATED", at: created, byKey: rep.key },
      { event: "SENT", at: submitted, byKey: rep.key },
      { event: "APPROVED", at: reviewed, byKey: by },
    ],
  };
}

// ctx: { today: 'YYYY-MM-DD' }; plan: { reps, managers, clients, visits }.
// Returns { rules, programs, changeRequests }.
function buildTourPrograms(dice, ctx, plan) {
  const current = plan.reps.map((rep) => currentProgram(dice, ctx, plan, rep));
  const next = buildNextMonth(dice, { ...ctx, month: nextMonthOf(ctx.today) }, plan)
    .map((program) => ({
      ...program,
      days: addJointDay(dice, program.days, plan.reps.find((r) => r.key === program.repKey)),
    }));
  return {
    rules: DEMO_RULES,
    programs: [...current, ...next],
    changeRequests: changeRequestsFor(ctx, plan, current),
  };
}

module.exports = {
  buildTourPrograms, daysFromVisits, currentProgram, DEMO_RULES,
};
