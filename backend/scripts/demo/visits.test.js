const { buildDemoPlan } = require("./plan");
const {
  addDays, daysBetween, monthsBetween, daySlot, VISIT_MINUTES,
} = require("./visits");

const TODAY = "2026-12-17";

function planAt(nowMinutes, { companyId = 1, today = TODAY, industry = "PHARMA" } = {}) {
  return buildDemoPlan({
    companyId,
    companyKey: "acme",
    industry,
    features: { categories: true },
    today,
    nowMinutes,
    taken: { usernames: new Set(), emails: new Set() },
  });
}

const statuses = (visits) => new Set(visits.map((v) => v.status));

describe("demo visits over time", () => {
  it("covers 8 weeks back to a week ahead (all of this month), Monday to Saturday", () => {
    // Act
    const { visits } = planAt(780);

    // Assert
    const dates = visits.map((v) => v.date).sort();
    expect(dates[0] >= addDays(TODAY, -56)).toBe(true);
    expect(dates[0] <= addDays(TODAY, -50)).toBe(true);
    expect(dates[dates.length - 1] >= addDays(TODAY, 7)).toBe(true);
    visits.forEach((v) => {
      expect(new Date(`${v.date}T00:00:00Z`).getUTCDay()).not.toBe(0);
      expect(v.date.startsWith(v.month)).toBe(true);
      if (v.month !== "2026-12") expect(v.date <= addDays(TODAY, 7)).toBe(true);
    });
  });

  it("marks past visits done or missed and future ones pending", () => {
    // Act
    const { visits } = planAt(780);

    // Assert
    visits.filter((v) => v.date < TODAY).forEach((v) => {
      expect(["Completed", "Missed", "InProgress"]).toContain(v.status);
    });
    visits.filter((v) => v.date > TODAY).forEach((v) => {
      expect(v.status).toBe("Pending");
      expect(v.review).toBeNull();
    });
  });

  it("gives the strong rep a better completion rate than the weak rep", () => {
    // Act
    const { visits, reps } = planAt(780);

    // Assert
    const rate = (rep) => {
      const past = visits.filter((v) => v.repKey === rep.key && v.date < TODAY);
      return past.filter((v) => v.review).length / past.length;
    };
    expect(rate(reps[0])).toBeGreaterThan(rate(reps[reps.length - 1]));
  });

  it("leaves one client with no completed visit this month", () => {
    // Act
    const { visits, neglectedKey } = planAt(1100);

    // Assert
    const mine = visits.filter((v) => v.clientKey === neglectedKey && v.month === "2026-12");
    expect(mine.length).toBeGreaterThan(0);
    mine.forEach((v) => expect(v.status).not.toBe("Completed"));
  });

  it("reports on every done visit: mostly approved, a few sent back", () => {
    // Act
    const { visits } = planAt(780);

    // Assert
    const reports = visits.filter((v) => v.review);
    const count = (review) => reports.filter((v) => v.review === review).length;
    expect(count("Approved")).toBeGreaterThan(count("Pending"));
    expect(count("Rejected")).toBeGreaterThan(0);
    reports.forEach((v) => {
      const expected = v.review === "Rejected" ? ["InProgress", "Missed"] : ["Completed"];
      expect(expected).toContain(v.status);
      expect(v.rating).toBeGreaterThanOrEqual(3);
      expect(typeof v.note).toBe("string");
    });
    visits.filter((v) => !v.review).forEach((v) => expect(v.status).not.toBe("Completed"));
  });
});

// Past visits of each rep's working day: { "repKey|date": [visit] }.
function pastDays(visits) {
  const days = new Map();
  visits.filter((v) => v.date < TODAY).forEach((v) => {
    const key = `${v.repKey}|${v.date}`;
    days.set(key, [...(days.get(key) || []), v]);
  });
  return days;
}

describe("demo visits on past days", () => {
  it("plans 4-7 visits per rep per working day, like today, mostly done", () => {
    // Act
    const { visits } = planAt(780);

    // Assert
    const days = [...pastDays(visits).values()];
    days.forEach((day) => {
      const planned = day.filter((v) => !v.extra).length;
      expect(planned).toBeGreaterThanOrEqual(4);
      expect(planned).toBeLessThanOrEqual(7);
    });
    const all = days.flat().filter((v) => !v.extra);
    const done = all.filter((v) => v.status === "Completed" || v.review).length;
    expect(done / all.length).toBeGreaterThan(0.6);
    expect(all.some((v) => v.status === "Missed")).toBe(true);
  });

  it("adds a few done extra visits, never to the neglected client or on a leave day", () => {
    // Act
    const { visits, neglectedKey, workDays } = planAt(780);

    // Assert
    const extras = visits.filter((v) => v.extra);
    const repDays = pastDays(visits).size;
    expect(extras.length).toBeGreaterThan(repDays * 0.1);
    expect(extras.length).toBeLessThan(repDays * 0.4);
    const leaves = workDays.filter((d) => d.type === "LEAVE");
    extras.forEach((v) => {
      expect(v.date < TODAY).toBe(true);
      expect(v.clientKey).not.toBe(neglectedKey);
      expect(["Completed", "InProgress", "Missed"]).toContain(v.status);
      expect(v.review).not.toBeNull();
      expect(leaves.some((d) => d.repKey === v.repKey && d.date === v.date)).toBe(false);
    });
  });

  it("does none of a rep's visits on their leave day", () => {
    // Act
    const { visits, workDays } = planAt(780);

    // Assert
    const leaves = workDays.filter((d) => d.type === "LEAVE");
    expect(leaves).toHaveLength(2);
    leaves.forEach((leave) => {
      const theirs = visits.filter((v) => v.repKey === leave.repKey && v.date === leave.date);
      expect(theirs.length).toBeGreaterThan(0);
      theirs.forEach((v) => expect(v.status).toBe("Missed"));
    });
  });

  it("spaces a day's visits one after the other from 11:00, without overlaps", () => {
    // Act
    const { visits } = planAt(780);

    // Assert
    expect(daySlot(0, 5)).toBe(660);
    expect(daySlot(6, 7)).toBeLessThanOrEqual(1040);
    pastDays(visits).forEach((day) => {
      const sorted = [...day].sort((a, b) => a.slot - b.slot);
      sorted.slice(1).forEach((v, i) => {
        expect(v.slot).toBeGreaterThanOrEqual(sorted[i].slot + sorted[i].minutes);
      });
    });
  });
});

describe("demo visits today", () => {
  it("has 4-5 visits per rep, all pending before the day starts", () => {
    // Act
    const { visits, reps } = planAt(8 * 60);

    // Assert
    reps.forEach((rep) => {
      const mine = visits.filter((v) => v.repKey === rep.key && v.date === TODAY);
      expect(mine.length).toBe(rep.profile === "strong" ? 5 : 4);
    });
    expect(statuses(visits.filter((v) => v.date === TODAY))).toEqual(new Set(["Pending"]));
  });

  it("mixes done, in progress, missed and pending at midday, matching the clock", () => {
    // Arrange
    const now = 12 * 60 + 40;

    // Act
    const { visits } = planAt(now);

    // Assert
    const today = visits.filter((v) => v.date === TODAY);
    expect(statuses(today)).toEqual(new Set(["Completed", "InProgress", "Missed", "Pending"]));
    today.forEach((v) => {
      if (v.status === "Completed") expect(v.slot + VISIT_MINUTES).toBeLessThanOrEqual(now);
      if (v.status === "InProgress") expect(v.slot).toBeLessThanOrEqual(now);
      if (v.status === "Pending") expect(v.slot + VISIT_MINUTES).toBeGreaterThan(now);
      if (v.review) expect(v.review).toBe("Pending");
    });
  });

  it("has nothing open left after the working day", () => {
    // Act
    const { visits } = planAt(20 * 60);

    // Assert
    const today = visits.filter((v) => v.date === TODAY);
    expect(statuses(today)).toEqual(new Set(["Completed", "Missed"]));
  });

  it("adds no visits on a Sunday", () => {
    // Act
    const { visits } = planAt(12 * 60, { today: "2026-12-20" });

    // Assert
    expect(visits.filter((v) => v.date === "2026-12-20")).toHaveLength(0);
  });
});

describe("date helpers", () => {
  it("adds days, counts days and lists months across a year end", () => {
    // Assert
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(monthsBetween("2026-11", "2027-01")).toEqual(["2026-11", "2026-12", "2027-01"]);
  });
});
