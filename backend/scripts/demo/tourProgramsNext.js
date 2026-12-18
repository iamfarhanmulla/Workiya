const { autoFill } = require("../../src/services/tourAutoFill");
const { workingDays } = require("../../src/services/planDates");
const { addDays } = require("./visits");

// Next month's demo plans (tour programs), made with the product's auto-fill and evened out
// over the month, in a mix of statuses taken from STATUS_CYCLE through the reps team by team
// (40% sent, 25% approved, 10% sent back, 15% draft, 10% not started), and the demo change
// requests on this month's approved plans. Pure; see tourPrograms.js.

const STATUS_CYCLE = Object.freeze([
  "SUBMITTED", "APPROVED", "SENT_BACK", "SUBMITTED", "DRAFT", "NOT_STARTED", "SUBMITTED",
  "APPROVED", "SUBMITTED", "DRAFT", "APPROVED", "SUBMITTED", "SENT_BACK", "SUBMITTED",
  "APPROVED", "DRAFT", "SUBMITTED", "NOT_STARTED", "APPROVED", "SUBMITTED",
]);
const SENT_BACK_NOTE = "Please plan the missing days and spread the visits more evenly.";
const COMMENTS = Object.freeze([
  "Can you plan this day as well?",
  "Please add a visit to your top clients here.",
]);
const CHANGES = Object.freeze([
  ["CLIENT_AVAILABILITY", "The client can meet only on another day this week."],
  ["ROUTE_CHANGE", "Road works on the usual route, so the visits change."],
]);
const AUTO_FILL_RULES = Object.freeze({ autoFillMaxAreas: 2, farAreaKm: 15, maxVisitsPerDay: 12 });
const MAX_MOVES = 2000;

const at = (date, minutes) => ({ date, minutes });

function nextMonthOf(today) {
  const date = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  return date.toISOString().slice(0, 7);
}

// A number per branch and area (auto-fill groups clients by area id).
const areaKey = (client) => client.branch * 10 + (client.area ?? 0) + 1;

function areaCentres(clients) {
  const sums = new Map();
  clients.forEach((c) => {
    const sum = sums.get(areaKey(c)) || { lat: 0, lng: 0, n: 0 };
    sums.set(areaKey(c), { lat: sum.lat + c.latitude, lng: sum.lng + c.longitude, n: sum.n + 1 });
  });
  return [...sums].map(([id, s]) => ({ id, latitude: s.lat / s.n, longitude: s.lng / s.n }));
}

// Moves clients from the fullest day to the emptiest one (never twice a day) until the days
// differ by at most one visit, so the month has no empty working date left.
function lastMovable(high, low) {
  for (let i = high.length - 1; i >= 0; i -= 1) {
    if (!low.includes(high[i])) return i;
  }
  return -1;
}

function evenOut(days, dates) {
  const lists = new Map(dates.map((date) => [date, []]));
  days.forEach((d) => lists.set(d.date, [...d.clientKeys]));
  for (let moves = 0; moves < MAX_MOVES; moves += 1) {
    const sorted = [...lists.values()].sort((a, b) => a.length - b.length);
    const [low, high] = [sorted[0], sorted[sorted.length - 1]];
    const index = lastMovable(high, low);
    if (high.length - low.length <= 1 || index < 0) break;
    low.push(high.splice(index, 1)[0]);
  }
  return [...lists].filter(([, keys]) => keys.length > 0)
    .map(([date, clientKeys]) => ({ date, clientKeys, jointKey: null }));
}

// The rep's month planned by auto-fill, about the same number of visits every working day.
function filledDays(plan, rep, dates) {
  const mine = plan.clients.filter((c) => c.repKey === rep.key);
  const need = mine.reduce((sum, c) => sum + c.visitsPerMonth, 0);
  const perDay = Math.max(1, Math.ceil(need / Math.max(1, dates.length)));
  const filled = autoFill({
    dates,
    clients: mine.map((c) => ({
      id: c.key,
      name: c.name,
      areaId: areaKey(c),
      needed: c.visitsPerMonth,
      categorySort: -c.visitsPerMonth,
    })),
    areas: areaCentres(mine),
    planned: new Map(),
    rules: {
      ...AUTO_FILL_RULES,
      maxVisitsPerDay: Math.min(AUTO_FILL_RULES.maxVisitsPerDay, perDay),
      workingDays: dates.length,
    },
  });
  return evenOut(filled.map((d) => ({ date: d.date, clientKeys: d.accountIds })), dates);
}

// Leaves `count` days of the plan empty (picked by the dice). Returns { days, cleared }.
function clearDays(dice, days, count) {
  const cleared = dice.shuffle(days.map((d) => d.date)).slice(0, count);
  return { days: days.filter((d) => !cleared.includes(d.date)), cleared: cleared.sort() };
}

function sentProgram(dice, ctx, base, n) {
  const { days, cleared } = clearDays(dice, base.days, n % 2 === 1 ? 2 : 0);
  const submitted = at(addDays(ctx.today, -dice.int(0, 2)), dice.int(540, 1000));
  const opened = n % 3 === 0 && submitted.date < ctx.today ? at(ctx.today, 540) : null;
  return {
    ...base, days, cleared, submitted, opened,
  };
}

function reviewedProgram(dice, ctx, base, sentBack) {
  const { days, cleared } = clearDays(dice, base.days, sentBack ? 2 : 0);
  const submitted = at(addDays(ctx.today, -dice.int(3, 5)), dice.int(540, 1000));
  const reviewed = at(addDays(submitted.date, 1), dice.int(600, 1000));
  const by = base.reviewedByKey;
  const comments = sentBack ? days.slice(0, dice.int(1, 2)).map((d, i) => ({
    date: d.date, body: COMMENTS[i], byKey: by, at: reviewed,
  })) : [];
  return {
    ...base,
    days,
    cleared,
    submitted,
    opened: reviewed,
    reviewed,
    reviewNote: sentBack ? SENT_BACK_NOTE : null,
    comments,
  };
}

function eventsOf(program) {
  const { repKey } = program;
  const events = [
    { event: "CREATED", at: program.created, byKey: repKey },
    { event: "AUTO_FILLED", at: program.created, byKey: repKey },
    ...program.cleared.map((date) => ({
      event: "DAY_CLEARED", at: program.created, byKey: repKey, date,
    })),
  ];
  if (program.submitted) events.push({ event: "SENT", at: program.submitted, byKey: repKey });
  if (program.reviewed) {
    events.push({
      event: program.status,
      at: program.reviewed,
      byKey: program.reviewedByKey,
      note: program.reviewNote,
    });
  }
  return events;
}

function nextProgram(dice, ctx, plan, { rep, status, n }) {
  const base = {
    repKey: rep.key,
    month: ctx.month,
    status,
    linkVisits: false,
    createVisits: status === "APPROVED",
    created: at(addDays(ctx.today, -dice.int(6, 9)), dice.int(600, 1000)),
    submitted: null,
    opened: null,
    reviewed: null,
    reviewedByKey: rep.managerKey,
    reviewNote: null,
    days: filledDays(plan, rep, ctx.dates),
    cleared: [],
    comments: [],
  };
  let program;
  if (status === "DRAFT") program = { ...base, ...clearDays(dice, base.days, dice.int(2, 3)) };
  else if (status === "SUBMITTED") program = sentProgram(dice, ctx, base, n);
  else program = reviewedProgram(dice, ctx, base, status === "SENT_BACK");
  const { cleared, ...rest } = program;
  return { ...rest, events: eventsOf(program) };
}

// ctx: { today, month: 'YYYY-MM' }. Reps team by team (managers in order), statuses from the
// cycle; NOT_STARTED reps get no plan.
function buildNextMonth(dice, ctx, plan) {
  const dates = workingDays(ctx.month, "1970-01-01");
  const reps = plan.managers.flatMap((m) => plan.reps.filter((r) => r.managerKey === m.key));
  const seen = {};
  return reps.flatMap((rep, i) => {
    const status = STATUS_CYCLE[i % STATUS_CYCLE.length];
    seen[status] = (seen[status] ?? -1) + 1;
    if (status === "NOT_STARTED") return [];
    return [nextProgram(dice, { ...ctx, dates }, plan, { rep, status, n: seen[status] })];
  });
}

// Two PENDING change requests on this month's approved plans: on the first later day with 2+
// clients, the last client swapped for the rep's most visited client not on that day.
function changeRequestsFor(ctx, plan, programs) {
  const requests = [];
  programs.forEach((program) => {
    if (requests.length >= CHANGES.length) return;
    const day = program.days.find((d) => d.date > ctx.today && d.clientKeys.length >= 2);
    if (!day) return;
    const added = plan.clients
      .filter((c) => c.repKey === program.repKey && !day.clientKeys.includes(c.key))
      .sort((a, b) => b.visitsPerMonth - a.visitsPerMonth || a.key - b.key)[0];
    if (!added) return;
    const [reasonCode, note] = CHANGES[requests.length];
    requests.push({
      repKey: program.repKey,
      month: program.month,
      date: day.date,
      reasonCode,
      note,
      beforeKeys: day.clientKeys,
      clientKeys: [...day.clientKeys.slice(0, -1), added.key],
      at: at(ctx.today, 600),
    });
  });
  return requests;
}

module.exports = {
  buildNextMonth,
  changeRequestsFor,
  nextMonthOf,
  evenOut,
  filledDays,
  STATUS_CYCLE,
  SENT_BACK_NOTE,
};
