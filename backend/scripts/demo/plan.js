const { INDUSTRY_TEMPLATES } = require("../../src/constants/industryTemplates");
const { seededRandom, makeDice } = require("./random");
const { buildTeam } = require("./team");
const { buildClients } = require("./clients");
const { buildVisits } = require("./visits");
const { buildWorkDays, leaveDates } = require("./workDays");
const { buildTourPrograms } = require("./tourPrograms");
const { buildClientChanges } = require("./clientChanges");
const { buildClientLocations } = require("./clientLocations");
const { DEFAULT_CLIENT_CHANGE_RULES } = require("../../src/constants/clientChanges");

// The whole demo data plan of one company, built only from its id, industry template and the
// current date and time in its time zone. Pure and seeded: each part (team, clients, visits)
// has its own generator, so the same company keeps the same people and clients on every run.

const SEED = 7919;

function diceFor(companyId, part) {
  return makeDice(seededRandom(companyId * SEED + part));
}

// input: { companyId, companyKey, industry (template code or null), features: { categories },
//   today: "YYYY-MM-DD", nowMinutes, taken: { usernames: Set, emails: Set } }.
function buildDemoPlan(input) {
  const industry = INDUSTRY_TEMPLATES[input.industry] ? input.industry : "GENERAL";
  const template = INDUSTRY_TEMPLATES[industry];
  const team = buildTeam(diceFor(input.companyId, 1), {
    companyId: input.companyId,
    companyKey: input.companyKey,
    template,
    taken: input.taken,
  });
  const clients = buildClients(diceFor(input.companyId, 2), {
    industry,
    template,
    features: { categories: Boolean(input.features?.categories) },
    territory: team.territory,
    today: input.today,
  }, team.reps);
  const weakRep = team.reps[team.reps.length - 1];
  const neglectedKey = clients.find((c) => c.repKey === weakRep.key).key;
  const leaves = leaveDates(team.reps, input.today);
  const visits = buildVisits(diceFor(input.companyId, 3), {
    industry, today: input.today, nowMinutes: input.nowMinutes, neglectedKey, leaves,
  }, clients, team.reps);
  const workDays = buildWorkDays(diceFor(input.companyId, 4), {
    today: input.today, nowMinutes: input.nowMinutes, leaves,
  }, { reps: team.reps, clients, visits });
  const tourPrograms = buildTourPrograms(diceFor(input.companyId, 5), { today: input.today }, {
    reps: team.reps, managers: team.managers, clients, visits,
  });
  const clientChanges = buildClientChanges(diceFor(input.companyId, 6), {
    today: input.today, industry,
  }, { reps: team.reps, clients });
  const clientLocations = buildClientLocations(diceFor(input.companyId, 7), {
    rules: DEFAULT_CLIENT_CHANGE_RULES,
  }, { reps: team.reps, clients, visits });
  return {
    industry,
    ...team,
    clients,
    neglectedKey,
    visits,
    workDays,
    tourPrograms,
    clientChanges,
    clientLocations,
  };
}

function countBy(list, keyOf) {
  return list.reduce((counts, item) => {
    const key = keyOf(item);
    return { ...counts, [key]: (counts[key] ?? 0) + 1 };
  }, {});
}

// Counts for the dry-run and after-write summaries.
function summarize(plan, today) {
  const todays = plan.visits.filter((v) => v.date === today);
  return {
    managers: plan.managers.length,
    reps: plan.reps.length,
    invites: plan.invites.length,
    clients: plan.clients.length,
    clientsByType: countBy(plan.clients, (c) => c.typeCode ?? "UNTYPED"),
    visits: plan.visits.length,
    visitsByStatus: countBy(plan.visits, (v) => v.status),
    today: countBy(todays, (v) => v.status),
    reports: countBy(plan.visits.filter((v) => v.review), (v) => v.review),
    workDays: countBy(plan.workDays || [], (d) => d.status),
    tourPrograms: countBy(plan.tourPrograms?.programs || [], (p) => `${p.month} ${p.status}`),
    clientChanges: countBy(plan.clientChanges?.requests || [], (r) => `${r.type} ${r.status}`),
    clientLocations: countBy(plan.clientLocations?.requests || [], (r) => `${r.kind} ${r.status}`),
  };
}

function formatCounts(counts) {
  return Object.entries(counts).map(([key, n]) => `${key} ${n}`).join(", ") || "none";
}

function describePlan(summary) {
  return [
    `team ${summary.managers} managers + ${summary.reps} reps, ${summary.invites} pending invites`,
    `clients ${summary.clients} (${formatCounts(summary.clientsByType)})`,
    `visits ${summary.visits} (${formatCounts(summary.visitsByStatus)})`,
    `today ${formatCounts(summary.today)}`,
    `reports ${formatCounts(summary.reports)}`,
    `daily reports ${formatCounts(summary.workDays || {})}`,
    `monthly plans ${formatCounts(summary.tourPrograms || {})}`,
    `client changes ${formatCounts(summary.clientChanges || {})}`,
    `client locations ${formatCounts(summary.clientLocations || {})}`,
  ].join("\n    ");
}

module.exports = { buildDemoPlan, summarize, describePlan };
