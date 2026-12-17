import {
  blockBox, blockTime, nowPosition, timelineRows, timelineSpan,
} from "./timeline";

const NOW = new Date(2026, 11, 16, 11, 40);
const at = (h, m = 0, day = 16) => new Date(2026, 11, day, h, m).toISOString();

function visit(id, status, person, { due, done, account } = {}) {
  return {
    id,
    status,
    assignedTo: person?.[0] ?? null,
    assignedToName: person?.[1] ?? null,
    accountName: account ?? `Client ${id}`,
    dueAtUtc: due ?? null,
    completedAtUtc: done ?? null,
  };
}

const PRIYA = [7, "Priya"];
const AMIT = [8, "Amit"];

describe("blockTime", () => {
  it("uses today's completion time, else the due time, and skips cancelled", () => {
    // Arrange
    const done = visit(1, "Completed", PRIYA, { due: at(18), done: at(10, 15) });
    const doneYesterday = visit(2, "Completed", PRIYA, { due: at(18), done: at(10, 0, 15) });
    const cancelled = visit(3, "Cancelled", PRIYA, { due: at(12) });
    const noTime = visit(4, "Pending", PRIYA);

    // Act
    const times = [done, doneYesterday, cancelled, noTime].map((a) => blockTime(a, NOW));

    // Assert
    expect(times).toEqual([new Date(at(10, 15)), new Date(at(18)), null, null]);
  });
});

describe("timelineRows", () => {
  it("groups by person (by name) and shares a block per status and half hour", () => {
    // Arrange
    const items = [
      visit(1, "Pending", PRIYA, { due: at(18) }),
      visit(2, "Pending", PRIYA, { due: at(18, 10) }),
      visit(3, "Completed", PRIYA, { due: at(18), done: at(9, 20) }),
      visit(4, "Missed", AMIT, { due: at(18) }),
      visit(5, "Cancelled", AMIT, { due: at(12) }),
    ];

    // Act
    const rows = timelineRows(items, NOW);

    // Assert
    expect(rows.map((r) => r.name)).toEqual(["Amit", "Priya"]);
    const priya = rows[1].blocks.map((b) => [b.status, b.names]);
    expect(priya).toEqual([
      ["Completed", ["Client 3"]],
      ["Pending", ["Client 1", "Client 2"]],
    ]);
    expect(rows[1].blocks[1].hour).toBe(18);
  });

  it("puts work without an assignee on an Unassigned row", () => {
    // Arrange / Act
    const rows = timelineRows([visit(1, "Pending", null, { due: at(12) })], NOW);

    // Assert
    expect(rows).toEqual([expect.objectContaining({ id: "unassigned", name: "Unassigned" })]);
  });
});

describe("timelineSpan", () => {
  it("covers 9 am to 7 pm, widened for blocks outside it", () => {
    // Arrange
    const inside = [{ blocks: [{ hour: 10 }] }];
    const outside = [{ blocks: [{ hour: 7.5 }, { hour: 20.25 }] }];

    // Act / Assert
    expect(timelineSpan(inside)).toEqual({ start: 9, end: 19 });
    expect(timelineSpan(outside)).toEqual({ start: 7, end: 21 });
    expect(timelineSpan([])).toEqual({ start: 9, end: 19 });
  });
});

describe("blockBox", () => {
  it("places a half-hour block on the line and keeps it inside", () => {
    // Arrange
    const span = { start: 9, end: 19 };

    // Act / Assert
    expect(blockBox(14, span)).toEqual({ left: 50, width: 5 });
    expect(blockBox(19, span)).toEqual({ left: 95, width: 5 });
  });
});

describe("nowPosition", () => {
  it("is the fraction of the line passed, or null outside it", () => {
    // Arrange
    const span = { start: 9, end: 19 };

    // Act / Assert
    expect(nowPosition(span, new Date(2026, 11, 16, 14, 0))).toBe(0.5);
    expect(nowPosition(span, new Date(2026, 11, 16, 7, 0))).toBeNull();
  });
});
