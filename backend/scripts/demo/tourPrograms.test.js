/* eslint-disable @stylistic/max-len -- readable one-line fixture rows and test names */
const { buildDemoPlan, summarize, describePlan } = require("./plan");
const { buildTourPrograms, daysFromVisits, DEMO_RULES } = require("./tourPrograms");
const {
  evenOut, nextMonthOf, changeRequestsFor, STATUS_CYCLE, SENT_BACK_NOTE,
} = require("./tourProgramsNext");
const { seededRandom, makeDice } = require("./random");
const { workingDays } = require("../../src/services/planDates");

const TODAY = "2026-12-17"; // a Thursday

function planFor(companyId = 1) {
  return buildDemoPlan({
    companyId,
    companyKey: "acme",
    industry: "PHARMA",
    features: { categories: true },
    today: TODAY,
    nowMinutes: 780,
    taken: { usernames: new Set(), emails: new Set() },
  });
}

const byMonth = (plan, month) => plan.tourPrograms.programs.filter((p) => p.month === month);

describe("demo monthly plans: this month", () => {
  it("approves a plan for every rep made from their planned visits, one field day per date", () => {
    // Act
    const plan = planFor(1);

    // Assert
    const current = byMonth(plan, "2026-12");
    expect(current.map((p) => p.repKey)).toEqual(plan.reps.map((r) => r.key));
    current.forEach((program) => {
      expect(program).toMatchObject({ status: "APPROVED", linkVisits: true, createVisits: false });
      const planned = plan.visits.filter((v) => v.repKey === program.repKey && !v.extra && v.date.startsWith("2026-12"));
      expect(program.days.map((d) => d.date)).toEqual([...new Set(planned.map((v) => v.date))].sort());
      program.days.forEach((d) => {
        expect(new Set(d.clientKeys).size).toBe(d.clientKeys.length);
        expect(d.clientKeys.length).toBeGreaterThan(0);
      });
      expect(program.submitted.date < "2026-12-01").toBe(true);
      expect(program.reviewed.date > program.submitted.date).toBe(true);
      expect(program.events.map((e) => e.event)).toEqual(["CREATED", "SENT", "APPROVED"]);
    });
  });

  it("keeps a client once a day and leaves out extra visits", () => {
    // Arrange
    const rep = { key: "r0" };
    const plan = {
      visits: [
        {
          repKey: "r0", clientKey: 2, date: "2026-12-02", slot: 700,
        },
        {
          repKey: "r0", clientKey: 1, date: "2026-12-02", slot: 600,
        },
        {
          repKey: "r0", clientKey: 1, date: "2026-12-02", slot: 800,
        },
        {
          repKey: "r0", clientKey: 3, date: "2026-12-03", slot: 600, extra: true,
        },
        {
          repKey: "r1", clientKey: 4, date: "2026-12-03", slot: 600,
        },
        {
          repKey: "r0", clientKey: 5, date: "2027-01-04", slot: 600,
        },
      ],
    };

    // Act
    const days = daysFromVisits(plan, rep, "2026-12");

    // Assert
    expect(days).toEqual([{ date: "2026-12-02", clientKeys: [1, 2], jointKey: null }]);
  });
});

describe("demo monthly plans: next month", () => {
  it("fills next month with auto-fill in the status mix, team by team, without empty working dates", () => {
    // Act
    const plan = planFor(1);

    // Assert
    const next = byMonth(plan, "2027-01");
    const reps = plan.managers.flatMap((m) => plan.reps.filter((r) => r.managerKey === m.key));
    const expected = reps.map((r, i) => [r.key, STATUS_CYCLE[i]]).filter(([, s]) => s !== "NOT_STARTED");
    expect(next.map((p) => [p.repKey, p.status])).toEqual(expected);
    const dates = workingDays("2027-01", "1970-01-01");
    next.forEach((program) => {
      expect(program.days.every((d) => dates.includes(d.date))).toBe(true);
      const sizes = program.days.map((d) => d.clientKeys.length);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      expect(Math.max(...sizes)).toBeLessThanOrEqual(12);
      expect(program.createVisits).toBe(program.status === "APPROVED");
    });
    const draft = next.find((p) => p.status === "DRAFT");
    expect(dates.length - draft.days.length).toBeGreaterThanOrEqual(2);
    expect(dates.length - draft.days.length).toBeLessThanOrEqual(3);
    expect(draft.submitted).toBeNull();
  });

  it("sends back with a note and day comments, and reviews after sending", () => {
    // Act
    const next = byMonth(planFor(1), "2027-01");

    // Assert
    const sentBack = next.find((p) => p.status === "SENT_BACK");
    expect(sentBack.reviewNote).toBe(SENT_BACK_NOTE);
    expect(sentBack.comments.length).toBeGreaterThanOrEqual(1);
    expect(sentBack.comments.length).toBeLessThanOrEqual(2);
    expect(sentBack.events.map((e) => e.event)).toContain("SENT_BACK");
    next.filter((p) => p.reviewed).forEach((p) => {
      expect(p.reviewed.date > p.submitted.date).toBe(true);
      expect(p.reviewed.date <= TODAY).toBe(true);
    });
    const submitted = next.filter((p) => p.status === "SUBMITTED");
    expect(submitted.length).toBeGreaterThan(0);
    submitted.forEach((p) => {
      expect(p.submitted.date <= TODAY).toBe(true);
      expect(p.events.map((e) => e.event)).toEqual(expect.arrayContaining(["CREATED", "AUTO_FILLED", "SENT"]));
    });
  });

  it("works out the next month across a year end", () => {
    // Act / Assert
    expect(nextMonthOf("2026-12-17")).toBe("2027-01");
    expect(nextMonthOf("2027-01-31")).toBe("2027-02");
  });

  it("evens out the days and never puts a client twice on a day", () => {
    // Act
    const days = evenOut([
      { date: "2027-01-01", clientKeys: [1, 2, 3, 4, 5] },
      { date: "2027-01-02", clientKeys: [6] },
    ], ["2027-01-01", "2027-01-02", "2027-01-04"]);
    const stuck = evenOut([{ date: "2027-01-01", clientKeys: [1, 1, 1] }, { date: "2027-01-02", clientKeys: [1] }], ["2027-01-01", "2027-01-02"]);

    // Assert
    expect(days.map((d) => d.clientKeys.length)).toEqual([2, 2, 2]);
    expect(days.flatMap((d) => d.clientKeys).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(stuck.map((d) => d.clientKeys.length)).toEqual([3, 1]);
  });
});

describe("demo monthly plans: change requests, joint working, rules", () => {
  it("asks two changes on later days of this month's approved plans", () => {
    // Act
    const { tourPrograms, clients } = planFor(1);

    // Assert
    expect(tourPrograms.changeRequests).toHaveLength(2);
    tourPrograms.changeRequests.forEach((cr) => {
      expect(cr.date > TODAY).toBe(true);
      expect(cr.month).toBe("2026-12");
      expect(cr.clientKeys).toHaveLength(cr.beforeKeys.length);
      const added = cr.clientKeys.filter((k) => !cr.beforeKeys.includes(k));
      expect(added).toHaveLength(1);
      expect(clients[added[0]].repKey).toBe(cr.repKey);
    });
    expect(tourPrograms.changeRequests.map((cr) => cr.reasonCode)).toEqual(["CLIENT_AVAILABILITY", "ROUTE_CHANGE"]);
  });

  it("asks no change when no later day has two clients or every client is planned", () => {
    // Arrange
    const plan = { clients: [{ key: 0, repKey: "r0", visitsPerMonth: 2 }, { key: 1, repKey: "r0", visitsPerMonth: 4 }] };
    const programs = [
      { repKey: "r0", month: "2026-12", days: [{ date: "2026-12-18", clientKeys: [0] }] },
      { repKey: "r0", month: "2026-12", days: [{ date: "2026-12-18", clientKeys: [0, 1] }] },
    ];

    // Act / Assert
    expect(changeRequestsFor({ today: TODAY }, plan, programs)).toEqual([]);
  });

  it("plans joint working only with the rep's own manager, and writes the demo rule", () => {
    // Act
    const plan = planFor(2);

    // Assert
    const joint = plan.tourPrograms.programs.flatMap((p) => p.days.filter((d) => d.jointKey).map((d) => ({ p, d })));
    expect(joint.length).toBeGreaterThan(0);
    joint.forEach(({ p, d }) => {
      expect(d.jointKey).toBe(plan.reps.find((r) => r.key === p.repKey).managerKey);
    });
    expect(plan.tourPrograms.rules).toEqual(DEMO_RULES);
  });

  it("is the same on every run and is counted in the summary", () => {
    // Act
    const first = planFor(3);
    const again = planFor(3);
    const text = describePlan(summarize(first, TODAY));

    // Assert
    expect(again.tourPrograms).toEqual(first.tourPrograms);
    expect(text).toContain("monthly plans 2026-12 APPROVED");
  });

  it("builds nothing for a company without reps", () => {
    // Act
    const tours = buildTourPrograms(makeDice(seededRandom(1)), { today: TODAY }, {
      reps: [], managers: [{ key: "m0" }], clients: [], visits: [],
    });

    // Assert
    expect(tours).toEqual({ rules: DEMO_RULES, programs: [], changeRequests: [] });
  });
});
