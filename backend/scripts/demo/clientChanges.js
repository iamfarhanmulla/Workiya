const { addDays } = require("./visits");
const { namePatterns } = require("./clients");
const { FIRST_NAMES, LAST_NAMES, STREETS } = require("./names");

// Builds the demo client change requests of one company (scripts/demo/insertClientChanges.js
// writes them):
// - waiting: 8 new clients (some added during a visit, with 1-3 visits; 2 look like a client
//   the rep already has), 3 changes and 3 removals, sent over the last 0-6 days;
// - decided this month: about 40 (mostly approved, a few rejected).
// Clients are plan client indexes (clientKey); people are plan keys. Times are
// { date: 'YYYY-MM-DD', minutes } in the company's time zone (never after now when written).
// Pure and seeded by the caller's dice.

const WAITING_NEW = 8;
const WAITING_EDIT = 3;
const WAITING_REMOVE = 3;
const DUPLICATES = 2;
const DECIDED = Object.freeze({
  NEW_APPROVED: 14, EDIT_APPROVED: 18, EDIT_PARTLY: 2, EDIT_REJECTED: 3, REMOVE_REJECTED: 3,
});
const REMOVAL_REASONS = ["Retired", "Moved away", "Closed"];
const REASONS = [
  "Met during the area visit, sees many patients.",
  "New shop opened on the main road.",
  "Asked to be visited every month.",
  "Number changed, confirmed on call.",
];
const REJECT_NOTES = ["Already on the list under another name.", "Please confirm the address."];

const at = (date, minutes) => ({ date, minutes });
const randomPhone = (dice) => `+91 9${dice.digits(4)} ${dice.digits(5)}`;

// A waiting time: 0-6 days ago, office hours.
function waitingTime(dice, today) {
  return at(addDays(today, -dice.int(0, 6)), dice.int(540, 1080));
}

// A decision this month (sent 0-3 days before it).
function decidedTimes(dice, today) {
  const day = Number(today.slice(8, 10));
  const decided = at(addDays(today, -dice.int(0, day - 1)), dice.int(600, 1080));
  return { sent: at(addDays(decided.date, -dice.int(0, 3)), dice.int(540, 1000)), decided };
}

function newName(dice, ctx, source) {
  return dice.pick(namePatterns(ctx.industry, source.typeCode))
    .replace("{f}", dice.pick(FIRST_NAMES))
    .replace("{l}", dice.pick(LAST_NAMES))
    .replace("{a}", source.city)
    .replace("{c}", source.city);
}

// Visits of a client added during a visit: the day it was sent, then on later days to today.
function visitsOf(dice, today, sent) {
  const count = dice.int(1, 3);
  return Array.from({ length: count }, (_, i) => {
    const date = i === 0 ? sent.date : addDays(sent.date, i);
    return date > today ? null : at(date, Math.min(sent.minutes + 20 + i * 30, 1380));
  }).filter(Boolean);
}

function waitingNew(dice, ctx, source, index) {
  const duplicate = index < DUPLICATES;
  const sent = waitingTime(dice, ctx.today);
  const fromVisit = duplicate ? false : dice.chance(0.5);
  return {
    type: "NEW",
    status: "PENDING",
    repKey: source.repKey,
    source: fromVisit ? "VISIT" : "CLIENTS",
    newClient: {
      name: duplicate ? `${source.name}s` : newName(dice, ctx, source),
      phone: duplicate ? source.phone : randomPhone(dice),
      sourceKey: source.key,
    },
    duplicateOfKey: duplicate ? source.key : null,
    visits: fromVisit ? visitsOf(dice, ctx.today, sent) : [],
    reason: dice.pick(REASONS),
    sent,
  };
}

// A new phone number (or address when the client has none). waiting: from the client's value
// to a new one; decided: from an old value to the client's value now.
function phoneChange(dice, client, waiting) {
  const field = client.phone ? "phoneNumber" : "address";
  const now = client.phone || client.address;
  const other = client.phone ? randomPhone(dice)
    : `${dice.int(1, 220)}, ${dice.pick(STREETS)} Road`;
  return { [field]: waiting ? { from: now, to: other } : { from: other, to: now } };
}

function waitingChange(dice, ctx, client, type) {
  const base = {
    type,
    status: "PENDING",
    repKey: client.repKey,
    clientKey: client.key,
    sent: waitingTime(dice, ctx.today),
  };
  if (type === "REMOVE") return { ...base, removalReason: dice.pick(REMOVAL_REASONS) };
  return { ...base, changes: phoneChange(dice, client, true), reason: dice.pick(REASONS) };
}

function decidedRequest(dice, ctx, client, kind) {
  const [type, outcome] = kind.split("_");
  const times = decidedTimes(dice, ctx.today);
  const status = { APPROVED: "APPROVED", PARTLY: "PARTLY_APPROVED", REJECTED: "REJECTED" }[outcome];
  const request = {
    type, status, repKey: client.repKey, clientKey: client.key, ...times, decisionNote: null,
  };
  if (status === "REJECTED") request.decisionNote = dice.pick(REJECT_NOTES);
  if (type === "REMOVE") return { ...request, removalReason: dice.pick(REMOVAL_REASONS) };
  if (type === "NEW") return { ...request, source: "CLIENTS", changes: { name: client.name } };
  const changes = {
    ...phoneChange(dice, client, false), notes: { from: null, to: "Prefers mornings." },
  };
  return {
    ...request,
    changes,
    reason: dice.pick(REASONS),
    appliedFields: status === "PARTLY_APPROVED" ? [Object.keys(changes)[0]] : null,
  };
}

// ctx: { today, industry }; plan: { reps, clients }. Returns { requests }.
function buildClientChanges(dice, ctx, plan) {
  const repKeys = new Set(plan.reps.filter((r) => r.managerKey).map((r) => r.key));
  const clients = dice.shuffle(plan.clients.filter((c) => repKeys.has(c.repKey)));
  if (clients.length === 0) return { requests: [] };
  const take = (() => {
    let next = 0;
    return () => {
      const client = clients[next % clients.length];
      next += 1;
      return client;
    };
  })();
  const requests = [
    ...Array.from({ length: WAITING_NEW }, (_, i) => waitingNew(dice, ctx, take(), i)),
    ...Array.from({ length: WAITING_EDIT }, () => waitingChange(dice, ctx, take(), "EDIT")),
    ...Array.from({ length: WAITING_REMOVE }, () => waitingChange(dice, ctx, take(), "REMOVE")),
    ...Object.entries(DECIDED).flatMap(([kind, n]) => Array.from(
      { length: n },
      () => decidedRequest(dice, ctx, take(), kind),
    )),
  ];
  const managerOf = new Map(plan.reps.map((r) => [r.key, r.managerKey]));
  return {
    requests: requests.map((r) => ({
      ...r, deciderKey: r.status === "PENDING" ? null : managerOf.get(r.repKey),
    })),
  };
}

module.exports = {
  buildClientChanges, DECIDED, WAITING_NEW, DUPLICATES,
};
