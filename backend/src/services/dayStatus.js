// Pure rules of a work day: lateness, worked minutes, locking and what the viewer may do.
// day: { userId, workDate "YYYY-MM-DD", status, countsAs, startedAt, endedAt, submittedAt,
//        unlockedAt }; rules: the company's rules (constants/dayRules DEFAULT_RULES shape).
const {
  localDate, localMinutes, timeToMinutes, daysBetween, minutesBetween,
} = require("./dayClock");
const { DAY_STATUSES, COUNTS_AS } = require("../constants/dayRules");

const {
  IN_PROGRESS, AUTO_CLOSED, SUBMITTED, SENT_BACK,
} = DAY_STATUSES;

// Not sent yet: still open, or closed automatically and waiting for the person to send it.
function isUnsent(status) {
  return status === IN_PROGRESS || status === AUTO_CLOSED;
}

// Started after the late-start time (local). Only days that count as present can be late.
function isLate(day, rules, timeZone) {
  if (day.countsAs !== COUNTS_AS.PRESENT || !day.startedAt) return false;
  return localMinutes(day.startedAt, timeZone) > timeToMinutes(rules.lateAfter);
}

// Sent on a later local date than the day itself.
function isSentLate(day, timeZone) {
  if (!day.submittedAt) return false;
  return localDate(day.submittedAt, timeZone) > day.workDate;
}

// Minutes between starting and ending the day; for an open day, until now. Null for leave
// and holiday days.
function workedMinutes(day, now = new Date()) {
  if (day.countsAs !== COUNTS_AS.PRESENT) return null;
  if (day.endedAt) return minutesBetween(day.startedAt, day.endedAt);
  if (day.status === IN_PROGRESS) return minutesBetween(day.startedAt, now);
  return null;
}

// A manager's unlock is good for sendWithinDays days (the day it was given counts as 0).
function recentlyUnlocked(day, rules, today, timeZone) {
  if (!day.unlockedAt) return false;
  return daysBetween(localDate(day.unlockedAt, timeZone), today) <= rules.sendWithinDays;
}

// An unsent day can be sent until workDate + sendWithinDays; after that it is locked unless a
// manager unlocked it recently. Today's open day and sent days are never locked.
function isLocked(day, rules, today, timeZone) {
  if (!isUnsent(day.status)) return false;
  if (day.workDate >= today) return false;
  if (daysBetween(day.workDate, today) <= rules.sendWithinDays) return false;
  return !recentlyUnlocked(day, rules, today, timeZone);
}

// An unsent day before today ("Yesterday isn't finished").
function isPendingPast(day, today) {
  return isUnsent(day.status) && day.workDate < today;
}

// ctx: { viewerId, rules, today, timeZone, mayReview (the viewer reviews this person) }.
function capabilities(day, ctx) {
  const locked = isLocked(day, ctx.rules, ctx.today, ctx.timeZone);
  const owner = ctx.viewerId === day.userId;
  const editable = day.status === SENT_BACK
    || (day.status === SUBMITTED && Boolean(ctx.rules.editAfterSend));
  return {
    locked,
    canEdit: owner && editable,
    canSend: owner && isUnsent(day.status) && !locked,
    canReview: Boolean(ctx.mayReview) && !owner && day.status === SUBMITTED,
  };
}

module.exports = {
  isUnsent,
  isLate,
  isSentLate,
  workedMinutes,
  recentlyUnlocked,
  isLocked,
  isPendingPast,
  capabilities,
};
