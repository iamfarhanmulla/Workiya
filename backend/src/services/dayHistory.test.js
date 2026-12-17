const { buildHistory } = require("./dayHistory");
const { dayRow, PERSON, MANAGER } = require("../../test/helpers/workDayFixtures");

const at = (time) => new Date(`2026-12-17T${time}:00Z`);
const audit = (eventType, time, extra = {}) => ({
  event_type: eventType,
  performed_at: at(time),
  by_json: PERSON,
  old_value: null,
  new_value: null,
  ...extra,
});

describe("buildHistory", () => {
  it("builds the timeline from the audit entries", () => {
    // Arrange
    const entries = [
      audit("DAY_STARTED", "04:00"),
      audit("DAY_ENDED", "13:00", { old_value: { status: "IN_PROGRESS" } }),
      audit("DAY_SENT_BACK", "14:00", { by_json: MANAGER, new_value: { note: "Fix km" } }),
      audit("DAY_UPDATED", "14:30", { new_value: { resent: false } }),
      audit("DAY_UPDATED", "14:40", { new_value: { resent: true } }),
      audit("DAY_APPROVED", "15:00", { by_json: MANAGER, new_value: {} }),
      audit("DAY_UNLOCKED", "15:10", { by_json: MANAGER }),
      audit("SOMETHING_ELSE", "15:20"),
    ];

    // Act
    const history = buildHistory(entries, dayRow({ status: "APPROVED" }));

    // Assert
    expect(history.map((h) => h.event)).toEqual([
      "STARTED", "ENDED", "SENT", "SENT_BACK", "EDITED", "SENT", "APPROVED", "UNLOCKED",
    ]);
    expect(history[3]).toEqual({
      event: "SENT_BACK", at: "2026-12-17T14:00:00.000Z", by: MANAGER, note: "Fix km",
    });
    expect(history[6].note).toBeNull();
  });

  it("shows a leave start as sent and an auto-closed day being sent later", () => {
    // Arrange
    const leave = [audit("DAY_STARTED", "04:00", { new_value: { status: "SUBMITTED" } })];
    const closed = [
      audit("DAY_STARTED", "04:00"),
      audit("DAY_ENDED", "05:00", { old_value: { status: "AUTO_CLOSED" } }),
    ];

    // Act
    const leaveHistory = buildHistory(leave, dayRow({ dt_counts_as: "LEAVE" }));
    const closedHistory = buildHistory(closed, dayRow({
      work_date: "2026-12-16", auto_closed: true, ended_at: new Date("2026-12-16T18:29:00Z"),
    }));

    // Assert
    expect(leaveHistory.map((h) => h.event)).toEqual(["STARTED", "SENT"]);
    expect(closedHistory.map((h) => h.event)).toEqual(["AUTO_CLOSED", "STARTED", "SENT"]);
    expect(closedHistory[0].by).toBeNull();
  });

  it("works the timeline out from the row when there are no audit entries", () => {
    // Arrange
    const row = dayRow({
      status: "SUBMITTED",
      ended_at: at("13:00"),
      submitted_at: at("13:01"),
      unlocked_at: at("12:00"),
      unlocker_json: MANAGER,
      reviewed_at: at("11:00"),
      reviewer_json: MANAGER,
      review_note: "Add areas",
    });

    // Act
    const history = buildHistory([], row);
    const approved = buildHistory([], dayRow({
      status: "APPROVED", reviewed_at: at("14:00"), dt_counts_as: "LEAVE", ended_at: at("04:00"),
    }));

    // Assert
    expect(history.map((h) => h.event)).toEqual(["STARTED", "SENT_BACK", "UNLOCKED", "ENDED",
      "SENT"]);
    expect(history[1]).toMatchObject({ by: MANAGER, note: "Add areas" });
    expect(approved.map((h) => h.event)).toEqual(["STARTED", "APPROVED"]);
  });
});
