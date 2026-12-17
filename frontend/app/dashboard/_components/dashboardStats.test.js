import {
  avatarTone, byRep, completedToday, completionTone, dayRange, expectedShare, greeting,
  hourLabel, hourlyCompletions, summarize,
} from "./dashboardStats";

const act = (status, assignedTo = 1, assignedToName = "Priya Deshmukh") => ({
  status, assignedTo, assignedToName,
});

describe("dayRange", () => {
  it("covers the local calendar day from midnight to the last millisecond", () => {
    // Arrange
    const now = new Date(2026, 9, 22, 15, 30);

    // Act
    const { dateFrom, dateTo } = dayRange(now);

    // Assert
    expect(new Date(dateFrom)).toEqual(new Date(2026, 9, 22, 0, 0, 0, 0));
    expect(new Date(dateTo)).toEqual(new Date(2026, 9, 22, 23, 59, 59, 999));
  });
});

describe("summarize", () => {
  it("counts each status and leaves cancelled out of planned", () => {
    // Arrange
    const items = ["Completed", "Completed", "Pending", "Missed", "Cancelled"].map((s) => act(s));

    // Act
    const result = summarize(items);

    // Assert
    expect(result.byStatus).toEqual({
      Pending: 1, InProgress: 0, Completed: 2, Cancelled: 1, Missed: 1,
    });
    expect(result.planned).toBe(4);
    expect(result.completion).toBe(50);
  });

  it("reports 0% when nothing is planned", () => {
    // Arrange / Act
    const result = summarize([]);

    // Assert
    expect(result.planned).toBe(0);
    expect(result.completion).toBe(0);
  });
});

describe("byRep", () => {
  it("groups by assignee, skips cancelled and sorts by completion", () => {
    // Arrange
    const items = [
      act("Completed", 1, "Priya"), act("Pending", 1, "Priya"),
      act("Completed", 2, "Karthik"), act("Cancelled", 2, "Karthik"),
      act("Missed", 3, "Imran"),
      act("Pending", null, null),
    ];

    // Act
    const rows = byRep(items);

    // Assert
    expect(rows.map((r) => [r.name, r.planned, r.done, r.missed, r.pct])).toEqual([
      ["Karthik", 1, 1, 0, 100],
      ["Priya", 2, 1, 0, 50],
      ["Imran", 1, 0, 1, 0],
      ["Unassigned", 1, 0, 0, 0],
    ]);
  });
});

describe("completionTone", () => {
  it.each([[100, "success"], [85, "success"], [84, "warning"], [60, "warning"], [59, "danger"]])(
    "%i%% is %s",
    (pct, tone) => {
      // Arrange / Act / Assert
      expect(completionTone(pct)).toBe(tone);
    },
  );
});

describe("expectedShare", () => {
  it.each([
    [new Date(2026, 11, 16, 8, 0), 0],
    [new Date(2026, 11, 16, 9, 0), 0],
    [new Date(2026, 11, 16, 13, 48), 48],
    [new Date(2026, 11, 16, 19, 0), 100],
    [new Date(2026, 11, 16, 22, 30), 100],
  ])("at %s is %i%%", (now, share) => {
    // Arrange / Act / Assert
    expect(expectedShare(now)).toBe(share);
  });
});

describe("hourLabel", () => {
  it.each([[0, "12 am"], [9, "9 am"], [12, "12 pm"], [13, "1 pm"], [23, "11 pm"]])(
    "%i is %s",
    (hour, label) => {
      // Arrange / Act / Assert
      expect(hourLabel(hour)).toBe(label);
    },
  );
});

describe("hourlyCompletions", () => {
  const now = new Date(2026, 11, 16, 11, 40);
  const doneAt = (h, m = 0, day = 16) => ({
    status: "Completed", completedAtUtc: new Date(2026, 11, day, h, m).toISOString(),
  });

  it("counts today's completions per hour from 9 am to the current hour", () => {
    // Arrange
    const items = [doneAt(9, 10), doneAt(9, 50), doneAt(11, 5), act("Pending"), doneAt(10, 0, 15)];

    // Act
    const bars = hourlyCompletions(items, now);

    // Assert
    expect(bars).toEqual([
      { label: "9 am", value: 2, now: false },
      { label: "10 am", value: 0, now: false },
      { label: "11 am", value: 1, now: true },
    ]);
  });

  it("widens the range for a completion outside the working day", () => {
    // Arrange
    const items = [doneAt(8, 30)];

    // Act
    const bars = hourlyCompletions(items, new Date(2026, 11, 16, 9, 15));

    // Assert
    expect(bars.map((b) => b.label)).toEqual(["8 am", "9 am"]);
  });

  it("has no bars before the working day starts", () => {
    // Arrange / Act
    const bars = hourlyCompletions([], new Date(2026, 11, 16, 7, 0));

    // Assert
    expect(bars).toEqual([]);
  });
});

describe("completedToday", () => {
  it("gives the completion time only for a completion today", () => {
    // Arrange
    const now = new Date(2026, 11, 16, 12, 0);
    const today = new Date(2026, 11, 16, 10, 0).toISOString();
    const yesterday = new Date(2026, 11, 15, 10, 0).toISOString();

    // Act
    const results = [
      completedToday({ status: "Completed", completedAtUtc: today }, now),
      completedToday({ status: "Completed", completedAtUtc: yesterday }, now),
      completedToday({ status: "Pending", completedAtUtc: today }, now),
    ];

    // Assert
    expect(results[0]).toEqual(new Date(today));
    expect(results.slice(1)).toEqual([null, null]);
  });
});

describe("avatarTone", () => {
  it("gives the same person the same tone every time", () => {
    // Arrange / Act
    const tones = [avatarTone(7), avatarTone(7), avatarTone("Neha Gupta")];

    // Assert
    expect(tones[0]).toBe(tones[1]);
    expect(["", "teal", "amber", "blue", "rose", "slate"]).toContain(tones[2]);
  });
});

describe("greeting", () => {
  it("greets by the time of day, switching at noon and 5 pm", () => {
    // Arrange
    const hours = [0, 11, 12, 16, 17, 23];

    // Act
    const greetings = hours.map(greeting);

    // Assert
    expect(greetings).toEqual(["Good morning", "Good morning", "Good afternoon",
      "Good afternoon", "Good evening", "Good evening"]);
  });
});
