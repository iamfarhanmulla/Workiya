import {
  chipCounts, chipsFor, designationsOf, filterRows, kpiTiles, lastActivityText, plannedArea,
  rowMapLink,
} from "./teamTodayModel";
import { teamQuery } from "./useTeamToday";

const ROWS = [
  {
    user: { name: "Amit Jadhav", designation: "TBM", branch: "Kalyan" }, status: "NOT_STARTED",
  },
  {
    user: { name: "Priya D", designation: "TBM", branch: "Thane" },
    status: "ON_FIELD",
    start: { latitude: 19.1, longitude: 72.9, address: "Ghodbunder Road" },
  },
  {
    user: { name: "Rahul G", designation: "ASM", branch: "Kalyan" },
    status: "REPORT_SENT",
    lastActivity: { at: null, text: "ended day", place: { latitude: 1, longitude: 2 } },
  },
  { user: { name: "Rohit P", designation: null, branch: null }, status: "LEAVE" },
];

describe("teamTodayModel", () => {
  it("counts rows per chip", () => {
    // Act
    const counts = chipCounts(ROWS);

    // Assert
    expect(counts).toMatchObject({
      ALL: 4, ON_FIELD: 1, NOT_STARTED: 1, ENDED: 1, OFF: 1, NO_VISITS: 0,
    });
  });

  it("filters by chip, designation and words in the name or places", () => {
    // Act / Assert
    expect(filterRows(ROWS, { chip: "ENDED" }).map((r) => r.user.name)).toEqual(["Rahul G"]);
    expect(filterRows(ROWS, { designation: "TBM" })).toHaveLength(2);
    expect(filterRows(ROWS, { search: "ghodbunder" })[0].user.name).toBe("Priya D");
    expect(filterRows(ROWS, { chip: "UNKNOWN" })).toHaveLength(4);
    expect(designationsOf(ROWS)).toEqual(["ASM", "TBM"]);
  });

  it("finds rows away from today's plan and reads the planned area", () => {
    // Arrange
    const rows = [
      {
        ...ROWS[1], plannedAreas: ["Thane", "Vashi"], plannedClients: 9, planMatch: "AWAY",
      },
      {
        ...ROWS[2], plannedAreas: [], plannedClients: null, planMatch: null,
      },
    ];

    // Act
    const counts = chipCounts(rows);

    // Assert
    expect(counts.AWAY).toBe(1);
    expect(chipCounts(rows, { awayFromPlan: 3 }).AWAY).toBe(3);
    expect(filterRows(rows, { chip: "AWAY" }).map((r) => r.user.name)).toEqual(["Priya D"]);
    expect(filterRows(rows, { search: "vashi" })).toHaveLength(1);
    expect(plannedArea(rows[0])).toEqual({ areas: "Thane, Vashi", clients: 9, match: "AWAY" });
    expect(plannedArea(rows[1])).toBeNull();
    expect(chipsFor(false).map((c) => c.key)).not.toContain("AWAY");
    expect(chipsFor(true).map((c) => c.key)).toContain("AWAY");
  });

  it("picks the map place and writes the last activity", () => {
    // Act / Assert
    expect(rowMapLink(ROWS[1])).toBe("https://www.google.com/maps?q=19.1,72.9");
    expect(rowMapLink(ROWS[2])).toBe("https://www.google.com/maps?q=1,2");
    expect(rowMapLink(ROWS[0])).toBeNull();
    expect(lastActivityText(null)).toBe("—");
    expect(lastActivityText({ at: null, text: "visit", place: { address: "Vashi" } }))
      .toBe("— · visit · Vashi");
  });

  it("builds the KPI tiles from the API numbers only", () => {
    // Arrange
    const kpis = {
      team: 23,
      started: 18,
      onTime: 16,
      late: 2,
      notStarted: 3,
      onLeave: 2,
      visitsDone: 142,
      planned: 186,
      jointWorking: ["Rahul G.", "Neha K."],
      reportsSent: 4,
      onField: 14,
    };

    // Act
    const tiles = kpiTiles(kpis, "DCRs");

    // Assert
    expect(tiles[0]).toMatchObject({ value: 18, total: 23, note: "16 on time · 2 late" });
    expect(tiles[1]).toMatchObject({ tone: "warning", note: "plus 2 on leave" });
    expect(tiles[2].note).toBe("7.9 per person · plan 186");
    expect(tiles[3]).toMatchObject({ value: 2, note: "Rahul G., Neha K." });
    expect(tiles[4]).toMatchObject({ label: "DCRs sent", note: "14 still on the field" });
  });

  it("asks for yesterday's date and the branch only when chosen", () => {
    // Act / Assert
    expect(teamQuery({ day: "today", branchId: "" })).toEqual({});
    expect(teamQuery({ day: "yesterday", branchId: 3 }, new Date(2026, 11, 1)))
      .toEqual({ date: "2026-11-30", branchId: 3 });
  });
});
