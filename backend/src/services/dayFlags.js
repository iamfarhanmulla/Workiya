// "Things to check" on a daily report. Worked out every time, never stored. The same rules
// in SQL (for the "only flagged" filter) live in repositories/workDaySql.js flaggedSql().
const { FLAG_CODES } = require("../constants/dayRules");

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

function pad(value) {
  return String(value).padStart(2, "0");
}

function clock(minutes) {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

function lateText({ late, startMinutes, sentLate }) {
  const parts = [];
  if (late) {
    parts.push(startMinutes === null || startMinutes === undefined
      ? "Started late" : `Started late at ${clock(startMinutes)}`);
  }
  if (sentLate) parts.push(late ? "sent on a later day" : "Sent on a later day");
  return parts.join(", ");
}

// facts: { farCount, missed, visitsExpected, kmAuto, kmReported, kmEdited, late,
//          startMinutes, sentLate, autoClosed, offPlanCount? }. offPlanCount: visits not in
// the person's approved monthly plan (0 when they have none or the company does not flag it).
// Returns [{ code, text }] in a fixed order.
function flagsFor(facts) {
  const flags = [];
  if (facts.farCount > 0) {
    flags.push({
      code: FLAG_CODES.FAR_VISIT,
      text: `${plural(facts.farCount, "visit", "visits")} far from the client's saved location`,
    });
  }
  if (facts.visitsExpected && facts.missed > 0) {
    flags.push({
      code: FLAG_CODES.PLAN_MISSED,
      text: `${plural(facts.missed, "planned visit", "planned visits")} not done`,
    });
  }
  if (facts.offPlanCount > 0) {
    flags.push({
      code: FLAG_CODES.OFF_PLAN,
      text: `${plural(facts.offPlanCount, "visit", "visits")} not in the approved plan`,
    });
  }
  if (facts.kmEdited) {
    flags.push({
      code: FLAG_CODES.KM_EDITED,
      text: `Km changed from ${facts.kmAuto} to ${facts.kmReported}`,
    });
  }
  if (facts.late || facts.sentLate) {
    flags.push({ code: FLAG_CODES.LATE, text: lateText(facts) });
  }
  if (facts.autoClosed) {
    flags.push({
      code: FLAG_CODES.AUTO_CLOSED, text: "Day was not ended; it was closed automatically",
    });
  }
  return flags;
}

module.exports = { flagsFor, clock };
