import {
  fmtDistance, kpiValues, newestFirst, ownAction, planPill, planText, routeUrl, tourPlanPill,
  visitsNote, whoWasMet,
} from "./detailModel";

describe("detailModel", () => {
  it("marks visits against the approved monthly plan", () => {
    // Act / Assert
    expect(tourPlanPill({ done: false, planned: true }).label).toBe("Planned, not done");
    expect(tourPlanPill({ done: true, offPlan: true })).toMatchObject({
      label: "Not in plan", tone: "warning",
    });
    expect(tourPlanPill({ done: true, planned: true }).label).toBe("Planned");
    expect(tourPlanPill({ done: true, planned: false }).label).toBe("Extra");
  });

  it("writes the day's plan in one line", () => {
    // Act / Assert
    expect(planText({ dayType: "Field work", areas: ["Kalyan", "Thane"], clients: 9 }, "stores"))
      .toBe("Field work · Kalyan, Thane · 9 stores");
    expect(planText({ dayType: "Meeting", areas: [], clients: 0 })).toBe("Meeting");
    expect(planText(null)).toBeNull();
  });

  it("writes distances in metres or km", () => {
    // Act / Assert
    expect(fmtDistance(40)).toBe("40 m");
    expect(fmtDistance(3820)).toBe("3.8 km");
    expect(fmtDistance(null)).toBeNull();
  });

  it("builds a route through start, visit check-ins and end", () => {
    // Arrange
    const day = {
      start: { latitude: 1, longitude: 2 },
      visitList: [{ checkIn: { latitude: 3, longitude: 4 } }, { checkIn: null }],
      end: { latitude: 5, longitude: 6 },
    };

    // Act
    const url = new URL(routeUrl(day));

    // Assert
    expect(url.origin + url.pathname).toBe("https://www.google.com/maps/dir/");
    expect(url.searchParams.get("origin")).toBe("1,2");
    expect(url.searchParams.get("waypoints")).toBe("3,4");
    expect(url.searchParams.get("destination")).toBe("5,6");
    expect(routeUrl({ start: { latitude: 1, longitude: 2 }, end: null })).toBeNull();
  });

  it("labels the plan of a visit", () => {
    // Act / Assert
    expect(planPill({ done: false, planned: true }).label).toBe("Not done");
    expect(planPill({ done: true, planned: true }).label).toBe("Planned");
    expect(planPill({ done: true, planned: false }).label).toBe("Extra");
  });

  it("puts the most met client type first", () => {
    // Arrange
    const byType = [
      {
        code: "C", singular: "Chemist", plural: "Chemists", count: 3,
      },
      {
        code: "D", singular: "Doctor", plural: "Doctors", count: 7,
      },
      {
        code: "S", singular: "Stockist", plural: "Stockists", count: 1,
      },
    ];

    // Act / Assert
    expect(whoWasMet(byType)).toEqual({
      value: 7, unit: "Doctors", note: "3 Chemists · 1 Stockist",
    });
    expect(whoWasMet([])).toEqual({ value: 0, unit: "", note: "nobody met" });
    expect(whoWasMet([byType[2]]).note).toBe("only this type");
  });

  it("describes visits against the plan and the KPI notes", () => {
    // Act / Assert
    expect(visitsNote({ planned: 9, plannedDone: 8, extra: 2 })).toBe("8 of 9 planned · 2 extra");
    expect(visitsNote({ planned: 0, extra: 3 })).toBe("3 extra");
    expect(visitsNote({ planned: 0, extra: 0 })).toBe("no plan for the day");
    expect(kpiValues({ workedMinutes: null, startedAt: null, km: null }))
      .toEqual({ worked: "—", span: "not started", travelNote: "no travel" });
    expect(kpiValues({
      km: 40, kmAuto: 38.5, kmEdited: true, travelMode: { name: "Car" },
    }).travelNote).toBe("Car · changed by hand (worked out 38.5 km)");
  });

  it("offers the right link on a person's own report", () => {
    // Act / Assert
    expect(ownAction({ id: 4, status: "SENT_BACK", canEdit: true }))
      .toEqual({ href: "/dashboard/daily-reports/end?id=4", label: "Fix and send again" });
    expect(ownAction({ id: 4, status: "AUTO_CLOSED", canSend: true }).label).toBe("Check & send");
    expect(ownAction({ id: 4, status: "SUBMITTED", canEdit: true }).label).toBe("Edit");
    expect(ownAction({ id: 4, status: "APPROVED" })).toBeNull();
  });
});

describe("newestFirst", () => {
  it("puts the latest step on top, sent above ended at the same time", () => {
    // Arrange (oldest first, as the API sends it)
    const history = [
      { event: "STARTED", at: "2026-12-16T03:42:00Z" },
      { event: "ENDED", at: "2026-12-16T13:00:00Z" },
      { event: "SENT", at: "2026-12-16T13:00:00Z" },
      { event: "APPROVED", at: "2026-12-17T05:00:00Z" },
    ];

    // Act
    const shown = newestFirst(history);

    // Assert
    expect(shown.map((h) => h.event)).toEqual(["APPROVED", "SENT", "ENDED", "STARTED"]);
    expect(history[0].event).toBe("STARTED");
    expect(newestFirst()).toEqual([]);
  });
});
