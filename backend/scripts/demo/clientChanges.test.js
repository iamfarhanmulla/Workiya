/* eslint-disable @stylistic/max-len -- readable one-line expectations */
const { buildDemoPlan } = require("./plan");
const { buildClientChanges, DECIDED, DUPLICATES } = require("./clientChanges");
const { seededRandom, makeDice } = require("./random");

const TODAY = "2026-12-19";

function planFor(companyId) {
  return buildDemoPlan({
    companyId,
    companyKey: `co${companyId}`,
    industry: "PHARMA",
    features: { categories: true },
    today: TODAY,
    nowMinutes: 600,
    taken: { usernames: new Set(), emails: new Set() },
  });
}

describe("buildClientChanges", () => {
  it("makes 14 waiting requests and the decided ones of this month", () => {
    // Act
    const { requests } = planFor(3).clientChanges;

    // Assert
    const waiting = requests.filter((r) => r.status === "PENDING");
    const count = (type) => waiting.filter((r) => r.type === type).length;
    expect([count("NEW"), count("EDIT"), count("REMOVE")]).toEqual([8, 3, 3]);
    const decided = Object.values(DECIDED).reduce((a, b) => a + b, 0);
    expect(requests.length - waiting.length).toBe(decided);
    requests.filter((r) => r.decided).forEach((r) => {
      expect(r.decided.date.slice(0, 7)).toBe("2026-12");
      expect(r.decided.date <= TODAY).toBe(true);
      expect(r.sent.date <= r.decided.date).toBe(true);
      expect(r.deciderKey).toBeTruthy();
    });
  });

  it("makes duplicates look like an existing client and visits only up to today", () => {
    // Arrange
    const plan = planFor(3);
    const { requests } = plan.clientChanges;

    // Act
    const dups = requests.filter((r) => r.duplicateOfKey !== null && r.duplicateOfKey !== undefined);

    // Assert
    expect(dups).toHaveLength(DUPLICATES);
    dups.forEach((r) => {
      const existing = plan.clients[r.duplicateOfKey];
      expect(r.newClient.phone).toBe(existing.phone);
      expect(r.newClient.name).toContain(existing.name);
    });
    requests.flatMap((r) => r.visits || []).forEach((v) => expect(v.date <= TODAY).toBe(true));
    requests.filter((r) => r.source === "VISIT")
      .forEach((r) => expect(r.visits.length).toBeGreaterThan(0));
  });

  it("never asks twice about the same client while waiting", () => {
    // Act
    const { requests } = planFor(5).clientChanges;

    // Assert
    const keys = requests.filter((r) => r.status === "PENDING" && r.clientKey !== undefined)
      .map((r) => r.clientKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("makes nothing without reps that have a manager", () => {
    // Act
    const result = buildClientChanges(makeDice(seededRandom(1)), { today: TODAY }, {
      reps: [{ key: "r0", managerKey: null }], clients: [{ key: 0, repKey: "r0" }],
    });

    // Assert
    expect(result).toEqual({ requests: [] });
  });
});
