const { distanceMeters } = require("../../src/services/geo");

// Builds the demo client location requests of one company (scripts/demo/
// insertClientLocations.js writes them):
// - about 10% of the clients (at least 8 when there are enough) are saved without a location;
// - waiting: 6 first tags of those clients (one with weak GPS) and 2 moves of saved locations
//   (one right next to another client);
// - decided: 20 (first tags and moves, mostly approved; rejected first tags stay untagged).
// Every request is tied to the rep's latest visit with a report at that client (the writer
// finds the visit). Check-ins of demo visits are at the client's real spot, so the evidence
// (earlier check-ins near the new spot) is worked out here. Pure and seeded by the dice.

const UNTAGGED_SHARE = 0.1;
const WAITING_FIRST = 6;
const REJECTED_FIRST = 2;
const DECIDED = Object.freeze({ FIRST_APPROVED: 10, MOVE_APPROVED: 5, MOVE_REJECTED: 3 });
const WAITING_MOVE = 2;
const NEAR_M = 100;
const WEAK_ACCURACY_M = 120;
const MOVE_REASONS = [
  "Moved to a new building on the main road.",
  "Shifted to the first floor of the market complex.",
  "Now sits at the hospital campus.",
];
const REJECT_NOTES = ["The visits still check in at the old place.", "GPS looks off, tag again."];

const round7 = (n) => Number(n.toFixed(7));
const spot = (c) => ({ latitude: c.latitude, longitude: c.longitude });
const shift = (p, dLat, dLng) => ({
  latitude: round7(p.latitude + dLat), longitude: round7(p.longitude + dLng),
});
const metres = (a, b) => Math.round(distanceMeters(
  a.latitude,
  a.longitude,
  b.latitude,
  b.longitude,
));

// Visits with a report, by client key (the client's own rep only), oldest first.
function reportedVisits(plan) {
  const repOf = new Map(plan.clients.map((c) => [c.key, c.repKey]));
  const byClient = new Map();
  plan.visits.filter((v) => v.review && v.repKey === repOf.get(v.clientKey)).forEach((v) => {
    byClient.set(v.clientKey, [...(byClient.get(v.clientKey) || []), v]);
  });
  byClient.forEach((list) => list.sort((a, b) => a.date.localeCompare(b.date) || a.slot - b.slot));
  return byClient;
}

// Earlier check-ins (all but the tagging visit, the latest) against the new spot.
function evidenceOf(client, visits, newSpot) {
  const earlier = visits.slice(0, -1);
  const d = metres(spot(client), newSpot);
  const near = d <= NEAR_M ? earlier.length : 0;
  return {
    near,
    withGps: earlier.length,
    maxNearM: near > 0 ? d : null,
    last3Near: earlier.length > 0 ? d <= NEAR_M : null,
  };
}

function nearestOf(tagged, client, newSpot) {
  return tagged.filter((c) => c.key !== client.key).reduce((best, c) => {
    const distanceM = metres(spot(c), newSpot);
    return !best || distanceM < best.distanceM ? { id: c.key, name: c.name, distanceM } : best;
  }, null);
}

// One request. kind FIRST | MOVE; opts: { status, newSpot, from, accuracyM, reason }.
function requestOf(dice, ctx, client, opts) {
  const nearest = nearestOf(ctx.tagged, client, opts.newSpot);
  const checks = [
    ...(opts.accuracyM > ctx.rules.tagAccuracyM ? ["WEAK_GPS"] : []),
    ...(nearest && nearest.distanceM <= ctx.rules.nearClientWarnM ? ["NEAR_CLIENT"] : []),
  ];
  return {
    kind: opts.from ? "MOVE" : "FIRST",
    status: opts.status,
    repKey: client.repKey,
    clientKey: client.key,
    deciderKey: opts.status === "PENDING" ? null : ctx.managerOf.get(client.repKey) ?? null,
    changes: {
      kind: opts.from ? "MOVE" : "FIRST",
      ...opts.newSpot,
      accuracyM: opts.accuracyM,
      from: opts.from,
      address: null,
      distanceFromSavedM: opts.from ? metres(opts.from, opts.newSpot) : null,
      checks,
      evidence: evidenceOf(client, ctx.visits.get(client.key), opts.newSpot),
      nearestClientKey: nearest ? nearest.id : null,
      nearestClient: nearest ? { name: nearest.name, distanceM: nearest.distanceM } : null,
    },
    reason: opts.from ? dice.pick(MOVE_REASONS) : null,
    decisionNote: opts.status === "REJECTED" ? dice.pick(REJECT_NOTES) : null,
    decideHours: dice.int(1, 30),
  };
}

const jitter = (dice) => (dice.int(-12, 12) / 100000);
const nearSpot = (dice, c) => shift(spot(c), jitter(dice), jitter(dice));
const goodAccuracy = (dice) => dice.int(5, 35);
const farSpot = (dice, c, km) => shift(spot(c), (km / 111) * (dice.chance(0.5) ? 1 : -1), 0.002);

function waitingMoves(dice, ctx, clients) {
  return clients.slice(0, WAITING_MOVE).map((c, i) => {
    // The "same spot as another client" case uses the nearest tagged client within 3 km, so a
    // demo move never jumps to another city.
    const other = ctx.tagged
      .filter((t) => t.key !== c.key && !clients.includes(t))
      .map((t) => ({ t, m: metres(spot(t), spot(c)) }))
      .filter((x) => x.m <= 3000)
      .sort((x, y) => x.m - y.m)[0]?.t;
    const newSpot = i === 1 && other ? shift(spot(other), 0.00004, 0.00003) : farSpot(dice, c, 1.2);
    return requestOf(dice, ctx, c, {
      status: "PENDING", newSpot, from: spot(c), accuracyM: goodAccuracy(dice),
    });
  });
}

function decided(dice, ctx, clients) {
  const a = DECIDED.FIRST_APPROVED;
  const b = a + DECIDED.MOVE_APPROVED;
  const firsts = clients.slice(0, a);
  const movesOk = clients.slice(a, b);
  const movesNo = clients.slice(b, b + DECIDED.MOVE_REJECTED);
  return [
    ...firsts.map((c) => requestOf(dice, ctx, c, {
      status: "APPROVED", newSpot: spot(c), from: null, accuracyM: goodAccuracy(dice),
    })),
    ...movesOk.map((c) => requestOf(dice, ctx, c, {
      status: "APPROVED",
      newSpot: spot(c),
      from: farSpot(dice, c, 0.9),
      accuracyM: goodAccuracy(dice),
    })),
    ...movesNo.map((c) => requestOf(dice, ctx, c, {
      status: "REJECTED",
      newSpot: farSpot(dice, c, 0.7),
      from: spot(c),
      accuracyM: goodAccuracy(dice),
    })),
  ];
}

// ctx: { rules: { tagAccuracyM, nearClientWarnM } }; plan: { reps, clients, visits }.
// Returns { untaggedKeys, requests }.
function buildClientLocations(dice, ctx, plan) {
  const visits = reportedVisits(plan);
  const managerOf = new Map(plan.reps.map((r) => [r.key, r.managerKey]));
  const usable = dice.shuffle(plan.clients.filter((c) => managerOf.get(c.repKey)
    && visits.has(c.key)));
  const untaggedCount = Math.min(
    usable.length,
    Math.max(Math.round(plan.clients.length * UNTAGGED_SHARE), WAITING_FIRST + REJECTED_FIRST),
  );
  const untagged = usable.slice(0, untaggedCount);
  const untaggedKeys = new Set(untagged.map((c) => c.key));
  const tagged = plan.clients.filter((c) => !untaggedKeys.has(c.key));
  const full = {
    ...ctx, visits, managerOf, tagged,
  };
  const rest = usable.slice(untaggedCount);
  const firsts = untagged.slice(0, WAITING_FIRST + REJECTED_FIRST).map((c, i) => requestOf(
    dice,
    full,
    c,
    {
      status: i < WAITING_FIRST ? "PENDING" : "REJECTED",
      newSpot: nearSpot(dice, c),
      from: null,
      accuracyM: i === 0 ? WEAK_ACCURACY_M : goodAccuracy(dice),
    },
  ));
  return {
    untaggedKeys: [...untaggedKeys].sort((a, b) => a - b),
    requests: [
      ...firsts,
      ...waitingMoves(dice, full, rest.slice(0, WAITING_MOVE)),
      ...decided(dice, full, rest.slice(WAITING_MOVE)),
    ],
  };
}

module.exports = {
  buildClientLocations, WAITING_FIRST, WAITING_MOVE, DECIDED, REJECTED_FIRST,
};
