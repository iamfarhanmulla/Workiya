import dayTimeline from "./dayTimeline";

const LABELS = { activity: "Visit", activities: "Visits" };
const FIELD = { countsAs: "PRESENT", visitsExpected: true, name: "Field work" };

const SENT = {
  status: "SUBMITTED",
  dayType: FIELD,
  startedAt: "2026-12-17T03:42:00Z",
  start: { address: "Ghodbunder Road" },
  endedAt: "2026-12-17T13:10:00Z",
  end: null,
  km: 42.6,
  visits: {
    done: 10, planned: 9, plannedDone: 8, extra: 2, missed: 1,
  },
};

describe("dayTimeline", () => {
  it("lists start, visits, end and the wait for review of a field day", () => {
    // Arrange / Act
    const steps = dayTimeline(SENT, "Sanjay Patil", LABELS);

    // Assert
    expect(steps.map((s) => s.key)).toEqual(["start", "visits", "end", "review"]);
    expect(steps[0].sub).toContain("Ghodbunder Road");
    expect(steps[1].title).toBe("10 visits · 42.6 km");
    expect(steps[1].sub).toBe("8 of 9 planned · 2 extra · 1 missed with reason");
    expect(steps[3]).toMatchObject({ done: false, title: "Waiting for Sanjay Patil's review" });
  });

  it("shows who approved and skips visits on a non-field day", () => {
    // Arrange
    const day = {
      ...SENT,
      status: "APPROVED",
      dayType: { ...FIELD, visitsExpected: false },
      autoClosed: true,
      reviewedBy: { name: "Mona Rao" },
      reviewedAt: "2026-12-17T14:00:00Z",
    };

    // Act
    const steps = dayTimeline(day, null, LABELS);

    // Assert
    expect(steps.map((s) => s.key)).toEqual(["start", "end", "review"]);
    expect(steps[1].title).toBe("Day closed automatically, then sent");
    expect(steps[2]).toMatchObject({ done: true, title: "Approved by Mona Rao" });
  });

  it("has only the sent step and the review for a leave day", () => {
    // Arrange
    const day = {
      status: "SUBMITTED",
      dayType: { countsAs: "LEAVE", name: "Leave" },
      leaveReason: "Unwell",
      submittedAt: "2026-12-17T03:00:00Z",
    };

    // Act
    const steps = dayTimeline(day, null, LABELS);

    // Assert
    expect(steps[0].title).toBe("Leave sent");
    expect(steps[0].sub).toContain("Unwell");
    expect(steps[1].title).toBe("Waiting for your manager's review");
  });
});
