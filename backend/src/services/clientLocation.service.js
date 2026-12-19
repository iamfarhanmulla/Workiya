// Client locations with approval: a person tags a client's location from the phone GPS during
// their own visit. FIRST (the client has no saved location) or MOVE (it has one; a reason is
// needed). The saved location stays in use until an approver approves; a FIRST tag is saved at
// once when the rules say a first tag needs no approval. What the approver sees (GPS accuracy,
// earlier check-ins near the spot, the nearest other client) is worked out when it is asked
// and kept with the request, like the possible duplicates of a new client.
const db = require("../config/db");
const locationRepository = require("../repositories/clientLocation.repository");
const dataRepository = require("../repositories/clientChangeData.repository");
const { distanceMeters } = require("./geo");
const { changeError, invalid, notFound } = require("./clientChangeErrors");
const {
  REQUEST_TYPES: T, LIST_STATUSES: L, SOURCES, LOCATION_KINDS: K, LOCATION_CHECKS: C,
  NEAR_CHECK_IN_M, REQUEST_STATUSES: S, DECISIONS: D,
} = require("../constants/clientChanges");

const has = (value) => value !== null && value !== undefined;
const hasLocation = (account) => has(account.latitude) && has(account.longitude);
const num = (value) => (has(value) ? Number(value) : null);

// The person's own visit to this client, open or done today; throws otherwise.
async function assertOwnVisit(companyId, user, accountId, activityId) {
  const visit = await locationRepository.findVisit(companyId, activityId);
  const open = visit && ["Pending", "InProgress"].includes(visit.status);
  if (!visit || visit.assigned_to !== user.id || visit.account_id !== accountId
    || !(open || visit.done_today)) {
    throw invalid("Tag the location during your own visit to this client today.");
  }
}

// The checks that need a look: weak GPS, another client's saved location very close.
function checksOf(spot, nearest, rules) {
  const checks = [];
  if (spot.accuracyM > rules.tagAccuracyM) checks.push(C.WEAK_GPS);
  if (nearest && rules.nearClientWarnM > 0 && nearest.distanceM <= rules.nearClientWarnM) {
    checks.push(C.NEAR_CLIENT);
  }
  return checks;
}

// changes of a LOCATION request: the spot, where from, and what the approver sees.
async function snapshotOf(companyId, account, body, rules) {
  const kind = hasLocation(account) ? K.MOVE : K.FIRST;
  const spot = {
    accountId: account.id,
    activityId: body.activityId,
    latitude: body.latitude,
    longitude: body.longitude,
    nearM: NEAR_CHECK_IN_M,
  };
  const [found, nearRow] = await Promise.all([
    locationRepository.evidence(companyId, spot),
    locationRepository.nearestClient(companyId, spot),
  ]);
  const from = kind === K.MOVE
    ? { latitude: num(account.latitude), longitude: num(account.longitude) } : null;
  const nearest = nearRow ? { id: nearRow.id, name: nearRow.name, distanceM: nearRow.distance_m }
    : null;
  const accuracyM = Math.round(body.accuracyM);
  const address = kind === K.MOVE && body.address ? String(body.address).trim() || null : null;
  return {
    kind,
    latitude: body.latitude,
    longitude: body.longitude,
    accuracyM,
    from,
    address,
    distanceFromSavedM: from ? Math.round(distanceMeters(
      from.latitude,
      from.longitude,
      body.latitude,
      body.longitude,
    )) : null,
    checks: checksOf({ accuracyM }, nearest, rules),
    evidence: {
      near: found.near ?? 0,
      withGps: found.with_gps ?? 0,
      maxNearM: found.max_near ?? null,
      last3Near: found.last3_near ?? null,
    },
    nearestClient: nearest,
  };
}

// ctx: clientChangeRequest.service's ({ companyId, userId, rules, base, insert }).
// -> { id, accountId, saved } (saved: a first location stored without approval).
async function createLocation(ctx, user, body) {
  const account = await dataRepository.findAccount(ctx.companyId, body.accountId);
  if (!account || account.list_status !== L.LISTED) throw notFound("Client not found.");
  await assertOwnVisit(ctx.companyId, user, account.id, body.activityId);
  if (hasLocation(account) && !ctx.base.reason) throw invalid("Say why the location changes.");
  if (await locationRepository.pendingFor(ctx.companyId, account.id)) {
    throw changeError("CLIENT_CHANGE_PENDING", "A location for this client is already waiting.");
  }
  const changes = await snapshotOf(ctx.companyId, account, body, ctx.rules);
  const saved = changes.kind === K.FIRST && !ctx.rules.firstTagNeedsApproval;
  const target = { companyId: ctx.companyId, accountId: account.id, userId: ctx.userId };
  const id = await db.withTransaction(async (tx) => {
    const newId = await ctx.insert(tx, {
      ...ctx.base,
      type: T.LOCATION,
      accountId: account.id,
      activityId: body.activityId,
      source: SOURCES.VISIT,
      changes,
    });
    if (saved) {
      await locationRepository.markSaved(tx, { ...target, id: newId });
      await locationRepository.saveLocation(tx, target, changes);
    }
    return newId;
  });
  return { id, accountId: account.id, saved };
}

// What deciding a LOCATION request does (clientChangeApply.prepare's shape). APPROVE saves the
// spot on the client (and the new address with updateAddress); REJECT keeps the saved one.
function prepareLocation(ctx, row, account, body) {
  if (body.decision === D.MERGE) throw invalid("A location cannot be merged.");
  if (body.decision === D.REJECT) return { status: S.REJECTED, run: async () => {} };
  const changes = row.changes || {};
  const withAddress = Boolean(body.updateAddress && changes.address);
  const place = {
    latitude: changes.latitude,
    longitude: changes.longitude,
    address: withAddress ? changes.address : undefined,
  };
  const fields = withAddress ? ["latitude", "longitude", "address"] : ["latitude", "longitude"];
  return {
    status: S.APPROVED,
    appliedFields: fields,
    before: Object.fromEntries(fields.map((k) => [
      k, k === "address" ? account.address ?? null : num(account[k]),
    ])),
    after: Object.fromEntries(fields.map((k) => [k, place[k]])),
    run: (tx) => locationRepository.saveLocation(tx, ctx.target, place),
  };
}

module.exports = {
  createLocation, prepareLocation, snapshotOf, checksOf, hasLocation,
};
