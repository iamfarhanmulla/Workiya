import { areaOf, auditStats } from "./auditLook";

const CATEGORIES = [{ key: "SECURITY", label: "Sign-in & security" }];

const entry = (extra) => ({
  eventType: "AUTH_LOGOUT",
  category: "SECURITY",
  actor: { id: 1 },
  company: { id: 2 },
  ...extra,
});

describe("areaOf", () => {
  it("names the area from the event groups and colours it by category", () => {
    // Act
    const area = areaOf(entry(), CATEGORIES);

    // Assert
    expect(area).toEqual({ label: "Sign-in & security", tone: "info" });
  });

  it("shows a failed sign-in in red and falls back for unknown areas", () => {
    // Act
    const failed = areaOf(entry({ eventType: "AUTH_LOGIN_FAILED" }), CATEGORIES);
    const unknown = areaOf(entry({ category: "NEW" }), CATEGORIES);

    // Assert
    expect(failed.tone).toBe("bad");
    expect(unknown).toEqual({ label: "NEW", tone: "neutral" });
  });
});

describe("auditStats", () => {
  it("counts distinct people and companies and failed sign-ins on the loaded page", () => {
    // Arrange
    const items = [
      entry(),
      entry({ eventType: "AUTH_LOGIN_FAILED", actor: { id: null }, company: null }),
      entry({ actor: { id: 3 }, company: { id: 2 } }),
    ];

    // Act
    const stats = auditStats({ items, total: 40 }, "Last 7 days");

    // Assert
    expect(stats.map((s) => [s.label, s.value, s.note])).toEqual([
      ["Entries", 40, "Last 7 days"],
      ["People", 2, "on this page"],
      ["Companies", 1, "on this page"],
      ["Failed sign-ins", 1, "on this page"],
    ]);
    expect(stats[3]).toMatchObject({ tone: "rd", noteTone: "down" });
  });

  it("says the counts cover every entry when they all fit on one page", () => {
    // Act
    const stats = auditStats({ items: [entry()], total: 1 }, "Today");

    // Assert
    expect(stats[1].note).toBe("in these entries");
    expect(stats[3]).toMatchObject({ value: 0, tone: "gr", noteTone: undefined });
  });
});
