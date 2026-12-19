/* eslint-disable @stylistic/max-len -- readable one-line expectations */
const { buildDemoPlan } = require("./plan");
const {
  WAITING_FIRST, WAITING_MOVE, DECIDED, REJECTED_FIRST,
} = require("./clientLocations");
const { changesOf, requestRow } = require("./insertClientLocations");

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

describe("buildClientLocations", () => {
  it("leaves about a tenth of the clients untagged and asks for 6 first tags and 2 moves", () => {
    // Arrange
    const plan = planFor(3);

    // Act
    const { untaggedKeys, requests } = plan.clientLocations;

    // Assert
    expect(untaggedKeys.length).toBeGreaterThanOrEqual(WAITING_FIRST + REJECTED_FIRST);
    expect(untaggedKeys.length).toBeLessThanOrEqual(Math.max(8, Math.ceil(plan.clients.length * 0.1)));
    const waiting = requests.filter((r) => r.status === "PENDING");
    expect(waiting.filter((r) => r.kind === "FIRST")).toHaveLength(WAITING_FIRST);
    expect(waiting.filter((r) => r.kind === "MOVE")).toHaveLength(WAITING_MOVE);
    const decided = Object.values(DECIDED).reduce((a, b) => a + b, 0) + REJECTED_FIRST;
    expect(requests.length - waiting.length).toBe(decided);
    expect(new Set(requests.map((r) => r.clientKey)).size).toBe(requests.length);
  });

  it("asks first tags only for untagged clients and flags weak GPS and a spot next to another client", () => {
    // Arrange
    const { untaggedKeys, requests } = planFor(3).clientLocations;
    const untagged = new Set(untaggedKeys);

    // Act
    const waiting = requests.filter((r) => r.status === "PENDING");

    // Assert
    requests.filter((r) => r.kind === "FIRST" && r.status !== "APPROVED").forEach((r) => expect(untagged.has(r.clientKey)).toBe(true));
    requests.filter((r) => r.kind === "MOVE" || r.status === "APPROVED").forEach((r) => expect(untagged.has(r.clientKey)).toBe(false));
    expect(waiting[0].changes.checks).toContain("WEAK_GPS");
    expect(waiting.find((r) => r.kind === "MOVE" && r.changes.checks.includes("NEAR_CLIENT"))).toBeDefined();
    requests.filter((r) => r.kind === "MOVE").forEach((r) => {
      expect(r.reason).toBeTruthy();
      expect(r.changes.distanceFromSavedM).toBeGreaterThan(0);
    });
    requests.filter((r) => r.status !== "PENDING").forEach((r) => expect(r.deciderKey).toBeTruthy());
  });

  it("is the same on every run", () => {
    // Act / Assert
    expect(planFor(4).clientLocations).toEqual(planFor(4).clientLocations);
  });
});

describe("insertClientLocations rows", () => {
  it("points at the nearest client by id and maps people and clients", () => {
    // Arrange
    const ctx = { clientIds: [101, 102, 103], userIds: new Map([["r1", 31], ["m1", 21]]) };
    const request = {
      clientKey: 0,
      repKey: "r1",
      deciderKey: "m1",
      status: "APPROVED",
      reason: null,
      decisionNote: null,
      decideHours: 3,
      changes: { kind: "FIRST", nearestClientKey: 2, nearestClient: { name: "Gamma", distanceM: 40 } },
    };

    // Act
    const row = requestRow(ctx, request);
    const none = changesOf(ctx, { kind: "FIRST", nearestClientKey: null, nearestClient: null });

    // Assert
    expect(row).toEqual({
      account_id: 101,
      user_id: 31,
      status: "APPROVED",
      changes: { kind: "FIRST", nearestClient: { id: 103, name: "Gamma", distanceM: 40 } },
      reason: null,
      decider: 21,
      note: null,
      decide_hours: 3,
    });
    expect(none).toEqual({ kind: "FIRST", nearestClient: null });
  });
});
