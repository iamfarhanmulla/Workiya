const {
  isUnsent, isLate, isSentLate, workedMinutes, recentlyUnlocked, isLocked, isPendingPast,
  capabilities,
} = require("./dayStatus");
const { DEFAULT_RULES } = require("../constants/dayRules");

const IST = "Asia/Kolkata";
const NY = "America/New_York";
const RULES = { ...DEFAULT_RULES };
const TODAY = "2026-12-17";

function day(overrides = {}) {
  return {
    userId: 30,
    workDate: TODAY,
    status: "IN_PROGRESS",
    countsAs: "PRESENT",
    startedAt: "2026-12-17T04:00:00Z",
    endedAt: null,
    submittedAt: null,
    unlockedAt: null,
    ...overrides,
  };
}

describe("dayStatus lateness", () => {
  it.each([
    // 05:00 UTC = 10:30 IST exactly: not late; one minute more is late.
    ["2026-12-17T05:00:00Z", IST, false],
    ["2026-12-17T05:01:00Z", IST, true],
    ["2026-12-17T05:00:59Z", IST, false],
    // New York in winter is UTC-5: 15:30 UTC = 10:30, 15:31 UTC = 10:31.
    ["2026-12-17T15:30:00Z", NY, false],
    ["2026-12-17T15:31:00Z", NY, true],
    // New York in summer (UTC-4): 14:31 UTC = 10:31.
    ["2026-07-17T14:31:00Z", NY, true],
  ])("start at %s in %s late: %s", (startedAt, zone, late) => {
    // Act / Assert
    expect(isLate(day({ startedAt }), RULES, zone)).toBe(late);
  });

  it("never marks leave, holiday or a day without start as late", () => {
    // Arrange
    const startedAt = "2026-12-17T09:00:00Z";

    // Act / Assert
    expect(isLate(day({ startedAt, countsAs: "LEAVE" }), RULES, IST)).toBe(false);
    expect(isLate(day({ startedAt, countsAs: "HOLIDAY" }), RULES, IST)).toBe(false);
    expect(isLate(day({ startedAt: null }), RULES, IST)).toBe(false);
  });

  it("marks a day sent on a later local date as sent late", () => {
    // Act / Assert
    expect(isSentLate(day({ submittedAt: "2026-12-17T19:00:00Z" }), IST)).toBe(true);
    expect(isSentLate(day({ submittedAt: "2026-12-17T19:00:00Z" }), NY)).toBe(false);
    expect(isSentLate(day(), IST)).toBe(false);
  });
});

describe("dayStatus worked minutes", () => {
  it("counts start to end, or to now while open, and nothing for leave", () => {
    // Arrange
    const now = new Date("2026-12-17T06:00:00Z");

    // Act / Assert
    expect(workedMinutes(day({ endedAt: "2026-12-17T11:00:00Z", status: "SUBMITTED" })))
      .toBe(420);
    expect(workedMinutes(day(), now)).toBe(120);
    expect(workedMinutes(day({ status: "AUTO_CLOSED" }))).toBeNull();
    expect(workedMinutes(day({ countsAs: "LEAVE", status: "SUBMITTED" }))).toBeNull();
    expect(workedMinutes(day())).toBeGreaterThan(0);
  });
});

describe("dayStatus locking", () => {
  it.each([
    ["today's open day", day(), false],
    ["a sent day", day({ workDate: "2026-12-01", status: "SUBMITTED" }), false],
    ["a day within send days", day({ workDate: "2026-12-15", status: "AUTO_CLOSED" }), false],
    ["a day past send days", day({ workDate: "2026-12-14", status: "AUTO_CLOSED" }), true],
    ["an open day past send days", day({ workDate: "2026-12-10" }), true],
    ["a future day", day({ workDate: "2026-12-18" }), false],
    ["recently unlocked", day({
      workDate: "2026-12-01", status: "AUTO_CLOSED", unlockedAt: "2026-12-16T06:00:00Z",
    }), false],
    ["unlocked too long ago", day({
      workDate: "2026-12-01", status: "AUTO_CLOSED", unlockedAt: "2026-12-10T06:00:00Z",
    }), true],
  ])("%s locked: %s", (_name, value, locked) => {
    // Act / Assert
    expect(isLocked(value, RULES, TODAY, IST)).toBe(locked);
  });

  it("locks right after the day with sendWithinDays 0, until a same-day unlock", () => {
    // Arrange
    const rules = { ...RULES, sendWithinDays: 0 };
    const yesterday = day({ workDate: "2026-12-16", status: "AUTO_CLOSED" });

    // Act / Assert
    expect(isLocked(yesterday, rules, TODAY, IST)).toBe(true);
    expect(isLocked({ ...yesterday, unlockedAt: "2026-12-17T01:00:00Z" }, rules, TODAY, IST))
      .toBe(false);
    expect(recentlyUnlocked(yesterday, rules, TODAY, IST)).toBe(false);
  });

  it("knows unsent and pending past days", () => {
    // Act / Assert
    expect(isUnsent("IN_PROGRESS")).toBe(true);
    expect(isUnsent("AUTO_CLOSED")).toBe(true);
    expect(isUnsent("SENT_BACK")).toBe(false);
    expect(isPendingPast(day({ workDate: "2026-12-16" }), TODAY)).toBe(true);
    expect(isPendingPast(day(), TODAY)).toBe(false);
    expect(isPendingPast(day({ workDate: "2026-12-16", status: "APPROVED" }), TODAY)).toBe(false);
  });
});

describe("dayStatus capabilities", () => {
  const ctx = (overrides = {}) => ({
    viewerId: 30, rules: RULES, today: TODAY, timeZone: IST, mayReview: false, ...overrides,
  });

  it.each([
    ["IN_PROGRESS", {}, { canSend: true, canEdit: false, canReview: false }],
    ["SUBMITTED", {}, { canSend: false, canEdit: true, canReview: false }],
    ["SUBMITTED", { rules: { ...RULES, editAfterSend: false } }, { canEdit: false }],
    ["SENT_BACK", { rules: { ...RULES, editAfterSend: false } }, { canEdit: true }],
    ["APPROVED", {}, { canEdit: false, canSend: false }],
    ["SUBMITTED", { viewerId: 20, mayReview: true }, { canReview: true, canEdit: false }],
    ["SUBMITTED", { mayReview: true }, { canReview: false }],
    ["APPROVED", { viewerId: 20, mayReview: true }, { canReview: false }],
  ])("%s with %p gives %p", (status, overrides, expected) => {
    // Act
    const caps = capabilities(day({ status }), ctx(overrides));

    // Assert
    expect(caps).toMatchObject(expected);
  });

  it("cannot send a locked day", () => {
    // Act
    const caps = capabilities(day({ workDate: "2026-12-01", status: "AUTO_CLOSED" }), ctx());

    // Assert
    expect(caps).toMatchObject({ locked: true, canSend: false });
  });
});
