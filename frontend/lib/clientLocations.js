// Client locations (part of client changes): a client's spot is tagged from the phone's GPS
// during a visit, and moving a saved spot needs approval. Pure helpers for the visit screen,
// the Locations tab, the review drawers and the daily report.
import { askClientChange } from "@/lib/clientChanges";

export const DEFAULT_LOCATION_RULES = Object.freeze({
  allowTag: true,
  firstTagNeedsApproval: true,
  tagAccuracyM: 50,
  untaggedVisitMode: "ASK",
  nearClientWarnM: 15,
});

export const LOCATION_TAG_REQUIRED = "LOCATION_TAG_REQUIRED";
export const DEFAULT_FAR_VISIT_METERS = 500;

export const KIND_META = Object.freeze({
  FIRST: { label: "First tag", icon: "add_location_alt", tone: "acc" },
  MOVE: { label: "Move", icon: "map-pin-share", tone: "or" },
});

const EARTH_M = 6371000;
const rad = (deg) => (deg * Math.PI) / 180;

// Straight-line distance between two { latitude, longitude } points, in metres.
export function distanceM(a, b) {
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

// 80 -> "80 m", 1400 -> "1.4 km".
export function metresText(metres) {
  if (metres === null || metres === undefined || !Number.isFinite(Number(metres))) return "";
  const m = Number(metres);
  if (m < 1000) return `${Math.round(m)} m`;
  const km = m / 1000;
  return `${km >= 10 ? Math.round(km) : Number(km.toFixed(1))} km`;
}

export const mapsUrl = (latitude, longitude) => (
  `https://www.google.com/maps?q=${latitude},${longitude}`
);

export const coordsText = (p) => (p ? `${Number(p.latitude).toFixed(5)}, `
  + `${Number(p.longitude).toFixed(5)}` : "");

// How full the GPS bar is (4..100): full at 0 m, half at twice the limit's half.
export function accuracyPct(accuracyM, limitM) {
  if (!Number.isFinite(accuracyM) || !limitM) return 4;
  return Math.max(4, Math.min(100, Math.round(100 * (1 - accuracyM / (2 * limitM)))));
}

// Whether the phone's GPS is good enough to tag.
export const gpsGoodEnough = (accuracyM, limitM) => Number.isFinite(accuracyM)
  && accuracyM <= limitM;

// What the visit screen shows about the client's location:
// "SAVED" | "PENDING" | "TAG" | "FAR" | null. A tag required by the server (422) shows the tag
// card even after "Not now". st: { activity, rules, farM, checkIn, dismissed, sent,
// tagRequired, canAsk }.
export function visitCardKind(st) {
  const { activity, rules } = st;
  if (!activity?.accountId) return null;
  if (st.sent?.status === "APPROVED") return "SAVED";
  if (st.sent || activity.pendingLocationRequest) return "PENDING";
  if (!activity.accountHasLocation) {
    if (!st.canAsk || !rules.allowTag) return null;
    if (st.tagRequired || rules.untaggedVisitMode === "MUST") return "TAG";
    return rules.untaggedVisitMode === "NONE" || st.dismissed ? null : "TAG";
  }
  if (!st.checkIn || !activity.accountLocation || st.dismissed) return null;
  return distanceM(st.checkIn, activity.accountLocation) > st.farM ? "FAR" : null;
}

// POST /client-changes for a tag (FIRST) or a move (MOVE: reason, optional address).
export function askLocation(activity, position, extra = {}) {
  const body = {
    type: "LOCATION",
    accountId: activity.accountId,
    activityId: activity.id,
    latitude: position.latitude,
    longitude: position.longitude,
    accuracyM: position.accuracyM,
  };
  if (extra.reason?.trim()) body.reason = extra.reason.trim();
  if (extra.address?.trim()) body.address = extra.address.trim();
  return askClientChange(body);
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function goodText(loc) {
  const ev = loc.evidence || {};
  if (loc.kind === "MOVE") {
    const moved = `Moved ${metresText(loc.distanceFromSavedM)}`;
    if (ev.last3Near) return `${moved} · last 3 check-ins near the new spot`;
    if (ev.near) return `${moved} · ${plural(ev.near, "check-in")} near the new spot`;
    return moved;
  }
  if (!ev.withGps) return "No earlier check-ins";
  return `${ev.near} of ${plural(ev.withGps, "earlier check-in")} within`
    + ` ${metresText(ev.maxNearM ?? 0)}`;
}

// The Checks cell for a location request: { ok, text }. Weak GPS and a spot next to another
// client are warnings (the row then needs a look); otherwise what the earlier check-ins say.
export function checksText(loc) {
  if (!loc) return { ok: true, text: "" };
  const checks = loc.checks || [];
  const warn = [];
  if (checks.includes("WEAK_GPS")) warn.push(`Weak GPS (±${loc.accuracyM} m)`);
  if (checks.includes("NEAR_CLIENT") && loc.nearestClient) {
    warn.push(`${metresText(loc.nearestClient.distanceM)} from ${loc.nearestClient.name}'s`
      + " saved location");
  }
  if (warn.length) return { ok: false, text: warn.join(" · ") };
  return { ok: true, text: goodText(loc) };
}

// The Locations tab's four KPI tiles (StatTile props) from locationKpis.
export function locationKpiTiles(k = {}) {
  const by = k.waitingByKind || {};
  const total = k.clientsTotal ?? 0;
  const tagged = k.clientsWithLocation ?? 0;
  const pct = total ? Math.round((tagged / total) * 100) : 0;
  return [
    {
      key: "waiting",
      label: "Locations waiting",
      icon: "location_on",
      value: k.waiting ?? 0,
      note: `${plural(by.FIRST ?? 0, "first tag")} · ${plural(by.MOVE ?? 0, "move")}`,
    },
    {
      key: "tagged",
      label: "With a saved location",
      icon: "map-pin-check",
      iconTone: "ok",
      value: tagged,
      total,
      note: `${pct}% · ${total - tagged} still to tag`,
    },
    {
      key: "far",
      label: "Far visits this month",
      icon: "map-pin-exclamation",
      iconTone: "or",
      tone: k.farVisitsThisMonth ? "warning" : undefined,
      value: k.farVisitsThisMonth ?? 0,
      note: `Checked in more than ${metresText(k.farVisitMeters ?? DEFAULT_FAR_VISIT_METERS)}`
        + " away",
    },
    {
      key: "look",
      label: "Need a closer look",
      icon: "warning",
      iconTone: "rd",
      tone: k.needsLook ? "danger" : undefined,
      value: k.needsLook ?? 0,
      note: "Weak GPS or the same spot as another client",
    },
  ];
}

// Tags for a daily report visit: [{ key, label, icon?, tone }] ("loc" | "neutral" | "bad").
export function visitLocationTags(visit) {
  const req = visit.locationRequest;
  const rejected = req?.status === "REJECTED";
  if (req?.kind === "FIRST") {
    let label = req.status === "PENDING" ? "Location tagged · waiting" : "Location tagged";
    if (rejected) label = "Location tag rejected";
    return [{
      key: "tag", label, icon: "add_location_alt", tone: rejected ? "bad" : "loc",
    }];
  }
  if (req?.kind === "MOVE") {
    return [{
      key: "move", label: "Move asked", icon: "map-pin-share", tone: rejected ? "bad" : "loc",
    }];
  }
  if (visit.hasSavedLocation === false) {
    return [{ key: "none", label: "No saved location", tone: "neutral" }];
  }
  return [];
}
