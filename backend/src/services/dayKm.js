const { distanceMeters } = require("./geo");

// Km of a day worked out from its locations, in a straight line: the start point, each visit
// check-in in time order, then the end point. Points without coordinates are skipped.

function hasCoordinates(point) {
  return Boolean(point)
    && point.latitude !== null && point.latitude !== undefined
    && point.longitude !== null && point.longitude !== undefined
    && Number.isFinite(Number(point.latitude)) && Number.isFinite(Number(point.longitude));
}

function roundKm(km) {
  return Math.round(km * 10) / 10;
}

// points: [{ latitude, longitude }] in the order travelled. Null when there is no point at
// all; 0 with a single point.
function kmFromPoints(points) {
  const usable = (points || []).filter(hasCoordinates);
  if (usable.length === 0) return null;
  let meters = 0;
  for (let i = 1; i < usable.length; i += 1) {
    meters += distanceMeters(
      usable[i - 1].latitude,
      usable[i - 1].longitude,
      usable[i].latitude,
      usable[i].longitude,
    );
  }
  return roundKm(meters / 1000);
}

// start / end: { latitude, longitude } or null; visits: [{ at, latitude, longitude }].
function dayKm(start, visits, end) {
  const ordered = [...(visits || [])]
    .sort((a, b) => new Date(a.at) - new Date(b.at));
  return kmFromPoints([start, ...ordered, end]);
}

// An open (IN_PROGRESS) day row with km_auto filled in from its locations so far: the start
// point and the visits up to now (no end point yet), so the km can be shown before the day
// ends. Other days, and companies with km worked out off, keep the row as it is.
// points: [{ at, latitude, longitude }].
function withLiveKm(row, points, kmAutoOn = true) {
  if (!row || row.status !== "IN_PROGRESS" || !kmAutoOn) return row;
  const start = { latitude: row.start_latitude, longitude: row.start_longitude };
  return { ...row, km_auto: dayKm(start, points, null) };
}

// The km the day shows: what the person reported, else the worked-out km.
function shownKm(kmAuto, kmReported) {
  if (kmReported !== null && kmReported !== undefined) return Number(kmReported);
  return kmAuto === null || kmAuto === undefined ? null : Number(kmAuto);
}

// Changed by hand: both are known and they differ (with km worked out off there is nothing
// to compare with).
function kmEdited(kmAuto, kmReported) {
  if (kmReported === null || kmReported === undefined) return false;
  if (kmAuto === null || kmAuto === undefined) return false;
  return Number(kmReported) !== Number(kmAuto);
}

module.exports = {
  kmFromPoints, dayKm, shownKm, kmEdited, roundKm, withLiveKm,
};
