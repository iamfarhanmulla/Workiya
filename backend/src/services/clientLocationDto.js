// Client location requests as the API returns them (parts of the client change Request DTO,
// the Locations cards and the review drawer's check-ins).
const { toIso, toNumber } = require("./dto/activity.dto");
const { distanceMeters } = require("./geo");
const { REQUEST_TYPES } = require("../constants/clientChanges");

const list = (value) => (Array.isArray(value) ? value : []);

function pointOf(value) {
  if (!value || value.latitude === null || value.latitude === undefined) return null;
  return { latitude: toNumber(value.latitude), longitude: toNumber(value.longitude) };
}

// The `location` of a LOCATION request (null for other types), from its stored changes.
function toLocation(row) {
  if (row.request_type !== REQUEST_TYPES.LOCATION) return null;
  const c = row.changes && typeof row.changes === "object" ? row.changes : {};
  const evidence = c.evidence || {};
  const nearest = c.nearestClient;
  return {
    kind: c.kind ?? null,
    latitude: toNumber(c.latitude),
    longitude: toNumber(c.longitude),
    accuracyM: toNumber(c.accuracyM),
    from: pointOf(c.from),
    address: c.address ?? null,
    distanceFromSavedM: toNumber(c.distanceFromSavedM),
    checks: list(c.checks),
    evidence: {
      near: evidence.near ?? 0,
      withGps: evidence.withGps ?? 0,
      maxNearM: evidence.maxNearM ?? null,
      last3Near: evidence.last3Near ?? null,
    },
    nearestClient: nearest && nearest.id
      ? { id: nearest.id, name: nearest.name ?? null, distanceM: toNumber(nearest.distanceM) }
      : null,
  };
}

// Recent check-ins (clientLocation.repository.recentCheckIns) with their distance from the
// new spot.
function toCheckIns(rows, location) {
  return rows.map((r) => {
    const latitude = toNumber(r.latitude);
    const longitude = toNumber(r.longitude);
    return {
      latitude,
      longitude,
      at: toIso(r.at),
      byName: r.by_name ?? null,
      distanceFromNewM: location && location.latitude !== null
        ? Math.round(distanceMeters(latitude, longitude, location.latitude, location.longitude))
        : null,
    };
  });
}

// The Locations cards (clientLocationKpis.repository.locationKpis).
function toLocationKpis(row, farVisitMeters) {
  const r = row || {};
  return {
    waiting: r.waiting ?? 0,
    waitingByKind: { FIRST: r.first ?? 0, MOVE: r.move ?? 0 },
    needsLook: r.needs_look ?? 0,
    clientsWithLocation: r.tagged ?? 0,
    clientsTotal: r.total ?? 0,
    farVisitsThisMonth: r.far_visits ?? 0,
    farVisitMeters: farVisitMeters ?? null,
  };
}

module.exports = { toLocation, toCheckIns, toLocationKpis };
