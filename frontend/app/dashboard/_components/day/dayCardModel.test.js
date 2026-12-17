import {
  BLANK_START, cardView, dayKind, dayName, daysBetween, firstName, minutesSince, needsLocation,
  planPct, splitPending, reviewerName, sendWindow, startBody, startProblem,
} from "./dayCardModel";

const FIELD = {
  id: 1,
  code: "FIELD",
  name: "Field work",
  countsAs: "PRESENT",
  visitsExpected: true,
  locationNeeded: true,
};
const MEETING = {
  ...FIELD, id: 2, code: "MEETING", visitsExpected: false,
};
const LEAVE = {
  id: 5,
  code: "LEAVE",
  name: "Leave",
  countsAs: "LEAVE",
  visitsExpected: false,
  locationNeeded: false,
};
const HOLIDAY = {
  ...LEAVE, id: 6, code: "HOLIDAY", countsAs: "HOLIDAY",
};
const RULES = { locationRequired: true, finishYesterdayFirst: true, sendWithinDays: 2 };
const PLACE = { latitude: 19.2, longitude: 72.9, accuracyM: 12 };

describe("cardView", () => {
  it.each([
    ["IN_PROGRESS", "STARTED"],
    ["SUBMITTED", "SENT"],
    ["SENT_BACK", "SENT_BACK"],
    ["APPROVED", "APPROVED"],
    ["AUTO_CLOSED", "UNSENT"],
  ])("maps today's %s day to %s", (status, view) => {
    // Arrange / Act / Assert
    expect(cardView({ day: { status }, pending: [] })).toBe(view);
  });

  it("never blocks starting for locked days, only for days that can still be sent", () => {
    // Arrange
    const locked = [{ id: 4, locked: true }, { id: 3, locked: true }];
    const mixed = [{ id: 4, locked: true }, { id: 3, locked: false }];

    // Act / Assert
    expect(cardView({ day: null, pending: locked, rules: RULES })).toBe("START");
    expect(cardView({ day: null, pending: mixed, rules: RULES })).toBe("PENDING");
    expect(splitPending(mixed)).toEqual({ open: [mixed[1]], locked: [mixed[0]] });
    expect(splitPending()).toEqual({ open: [], locked: [] });
  });

  it("blocks starting while a past day is unsent, unless the rule is off", () => {
    // Arrange
    const pending = [{ id: 4 }];

    // Act / Assert
    expect(cardView({ day: null, pending, rules: RULES })).toBe("PENDING");
    expect(cardView({ day: null, pending, rules: { finishYesterdayFirst: false } })).toBe("START");
    expect(cardView({ day: null, pending: [] })).toBe("START");
    expect(cardView(null)).toBe("START");
  });
});

describe("day kinds and location", () => {
  it("tells field, other and away days apart", () => {
    // Arrange / Act / Assert
    expect(dayKind(FIELD)).toBe("FIELD");
    expect(dayKind(MEETING)).toBe("OTHER");
    expect(dayKind(LEAVE)).toBe("AWAY");
    expect(dayKind(null)).toBeNull();
  });

  it("needs location only when the type and the rule both ask for it", () => {
    // Arrange / Act / Assert
    expect(needsLocation(FIELD, RULES)).toBe(true);
    expect(needsLocation(FIELD, { locationRequired: false })).toBe(false);
    expect(needsLocation(LEAVE, RULES)).toBe(false);
  });
});

describe("startBody", () => {
  it("sends travel, companions and the location for a field day", () => {
    // Arrange
    const form = {
      ...BLANK_START, dayTypeId: 1, travelModeId: 3, companionIds: [8], meetingNote: "x",
    };

    // Act
    const body = startBody(form, FIELD, PLACE);

    // Assert
    expect(body).toEqual({
      dayTypeId: 1,
      travelModeId: 3,
      companionIds: [8],
      latitude: 19.2,
      longitude: 72.9,
      accuracyM: 12,
    });
  });

  it("adds the meeting note for a meeting day", () => {
    // Arrange
    const form = { ...BLANK_START, dayTypeId: 2, meetingNote: "  Monthly review  " };

    // Act
    const body = startBody(form, MEETING, null);

    // Assert
    expect(body).toEqual({ dayTypeId: 2, meetingNote: "Monthly review" });
  });

  it("sends only the reason and note for leave, with Other's own words", () => {
    // Arrange
    const form = {
      ...BLANK_START,
      dayTypeId: 5,
      leaveReason: "Other",
      otherReason: "Exam",
      note: " Back Mon ",
      travelModeId: 3,
    };

    // Act
    const body = startBody(form, LEAVE, PLACE);

    // Assert
    expect(body).toEqual({ dayTypeId: 5, leaveReason: "Exam", note: "Back Mon" });
  });
});

describe("startProblem", () => {
  it("asks for a day type, a leave reason and the location in turn", () => {
    // Arrange
    const form = { ...BLANK_START };

    // Act / Assert
    expect(startProblem(form, null, RULES, null)).toBe("Choose what kind of day it is.");
    expect(startProblem(form, LEAVE, RULES, null)).toBe("Choose a reason for the leave.");
    expect(startProblem(form, FIELD, RULES, null))
      .toBe("Your location is needed to start the day.");
    expect(startProblem(form, FIELD, RULES, PLACE)).toBe("");
    expect(startProblem(form, HOLIDAY, RULES, null)).toBe("");
  });
});

describe("small helpers", () => {
  it("counts minutes since a time, never below zero", () => {
    // Arrange
    const now = new Date("2026-12-17T06:00:00Z");

    // Act / Assert
    expect(minutesSince("2026-12-17T03:42:00Z", now)).toBe(138);
    expect(minutesSince("2026-12-17T07:00:00Z", now)).toBe(0);
    expect(minutesSince(null, now)).toBeNull();
  });

  it("names the reviewer and their first name when known", () => {
    // Arrange / Act / Assert
    expect(reviewerName({ reviewedBy: { name: "Sanjay Patil" } })).toBe("Sanjay Patil");
    expect(reviewerName({ reviewer: { name: "Mona Rao" } })).toBe("Mona Rao");
    expect(reviewerName({})).toBeNull();
    expect(firstName("Sanjay Patil")).toBe("Sanjay");
    expect(firstName(null)).toBeNull();
  });

  it("works out plan progress only when something was planned", () => {
    // Arrange / Act / Assert
    expect(planPct({ planned: 9, plannedDone: 5 })).toBe(56);
    expect(planPct({ planned: 0, plannedDone: 0 })).toBeNull();
  });

  it("counts company days and says how long is left to send", () => {
    // Arrange
    const fmt = (d) => `F:${d}`;

    // Act / Assert
    expect(daysBetween("2026-12-16", "2026-12-17")).toBe(1);
    expect(dayName("2026-12-16", "2026-12-17", fmt)).toBe("yesterday");
    expect(dayName("2026-12-14", "2026-12-17", fmt)).toBe("F:2026-12-14");
    expect(sendWindow({ date: "2026-12-16" }, "2026-12-17", RULES))
      .toBe("must be sent within 1 day");
    expect(sendWindow({ date: "2026-12-15" }, "2026-12-17", RULES)).toBe("must be sent today");
    expect(sendWindow({ date: "2026-12-10", locked: true }, "2026-12-17", RULES))
      .toBe("locked · ask your manager to unlock it");
    expect(sendWindow({ date: "2026-12-16" }, "2026-12-17", {})).toBe("waiting to be sent");
  });
});
