const { flagsFor, clock } = require("./dayFlags");

const NONE = {
  farCount: 0,
  missed: 0,
  visitsExpected: true,
  kmAuto: null,
  kmReported: null,
  kmEdited: false,
  late: false,
  startMinutes: 540,
  sentLate: false,
  autoClosed: false,
};

describe("dayFlags", () => {
  it("returns no flags for a clean day", () => {
    // Act / Assert
    expect(flagsFor(NONE)).toEqual([]);
  });

  it("lists every flag in a fixed order with readable texts", () => {
    // Act
    const flags = flagsFor({
      ...NONE,
      farCount: 2,
      missed: 1,
      kmAuto: 10.5,
      kmReported: 14,
      kmEdited: true,
      late: true,
      startMinutes: 652,
      sentLate: true,
      autoClosed: true,
      offPlanCount: 2,
    });

    // Assert
    expect(flags).toEqual([
      { code: "FAR_VISIT", text: "2 visits far from the client's saved location" },
      { code: "PLAN_MISSED", text: "1 planned visit not done" },
      { code: "OFF_PLAN", text: "2 visits not in the approved plan" },
      { code: "KM_EDITED", text: "Km changed from 10.5 to 14" },
      { code: "LATE", text: "Started late at 10:52, sent on a later day" },
      { code: "AUTO_CLOSED", text: "Day was not ended; it was closed automatically" },
    ]);
  });

  it("does not flag missed plan visits on a day type without visits", () => {
    // Act / Assert
    expect(flagsFor({ ...NONE, missed: 3, visitsExpected: false })).toEqual([]);
  });

  it("words lateness for each case", () => {
    // Act / Assert
    expect(flagsFor({ ...NONE, farCount: 1 })[0].text).toBe(
      "1 visit far from the client's saved location",
    );
    expect(flagsFor({ ...NONE, missed: 2 })[0].text).toBe("2 planned visits not done");
    expect(flagsFor({ ...NONE, offPlanCount: 1 })[0].text).toBe("1 visit not in the approved plan");
    expect(flagsFor({ ...NONE, sentLate: true })[0].text).toBe("Sent on a later day");
    expect(flagsFor({ ...NONE, late: true, startMinutes: null })[0].text).toBe("Started late");
    expect(clock(65)).toBe("01:05");
  });
});
