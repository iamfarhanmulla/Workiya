// The timeline of a work day: started, ended, closed automatically, sent, edited, approved,
// sent back, unlocked. Built from the day's audit entries; days written without them (older
// or demo data) get a timeline worked out from the row itself.
const { toIso } = require("./dto/activity.dto");
const { COUNTS_AS, DAY_STATUSES } = require("../constants/dayRules");

const entry = (event, at, by = null, note = null) => ({
  event, at: toIso(at), by: by ?? null, note: note ?? null,
});

const FROM_AUDIT = Object.freeze({
  DAY_STARTED: (e) => [entry("STARTED", e.performed_at, e.by_json)]
    .concat(e.new_value && e.new_value.status === DAY_STATUSES.SUBMITTED
      ? [entry("SENT", e.performed_at, e.by_json)] : []),
  DAY_ENDED: (e) => (e.old_value && e.old_value.status === DAY_STATUSES.AUTO_CLOSED
    ? [entry("SENT", e.performed_at, e.by_json)]
    : [entry("ENDED", e.performed_at, e.by_json), entry("SENT", e.performed_at, e.by_json)]),
  DAY_UPDATED: (e) => [entry(
    e.new_value && e.new_value.resent ? "SENT" : "EDITED",
    e.performed_at,
    e.by_json,
  )],
  DAY_APPROVED: (e) => [entry("APPROVED", e.performed_at, e.by_json, e.new_value?.note)],
  DAY_SENT_BACK: (e) => [entry("SENT_BACK", e.performed_at, e.by_json, e.new_value?.note)],
  DAY_UNLOCKED: (e) => [entry("UNLOCKED", e.performed_at, e.by_json)],
});

function reviewEvent(row) {
  if (!row.reviewed_at) return [];
  const event = row.status === DAY_STATUSES.APPROVED ? "APPROVED" : "SENT_BACK";
  return [entry(event, row.reviewed_at, row.reviewer_json, row.review_note)];
}

function fromRow(row) {
  const present = row.dt_counts_as === COUNTS_AS.PRESENT;
  const events = [entry("STARTED", row.started_at, row.user_json)];
  if (present && row.ended_at && !row.auto_closed) {
    events.push(entry("ENDED", row.ended_at, row.user_json));
  }
  if (row.submitted_at) events.push(entry("SENT", row.submitted_at, row.user_json));
  if (row.unlocked_at) events.push(entry("UNLOCKED", row.unlocked_at, row.unlocker_json));
  return events.concat(reviewEvent(row));
}

function byTime(a, b) {
  return new Date(a.at) - new Date(b.at);
}

// entries: workDayHistory.repository auditEntries rows; row: the day row.
function buildHistory(entries, row) {
  const hasAudit = entries.some((e) => e.event_type === "DAY_STARTED");
  const events = hasAudit
    ? entries.flatMap((e) => (FROM_AUDIT[e.event_type] ? FROM_AUDIT[e.event_type](e) : []))
    : fromRow(row);
  if (row.auto_closed && row.ended_at) events.push(entry("AUTO_CLOSED", row.ended_at));
  return events.sort(byTime);
}

module.exports = { buildHistory };
