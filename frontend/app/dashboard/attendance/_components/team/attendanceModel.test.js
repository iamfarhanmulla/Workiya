import {
  attendanceCsvColumns, cellTitle, kpiTiles, markByDate, markLabel, weekdayLetter,
} from "./attendanceModel";

describe("attendanceModel", () => {
  it("builds the KPI tiles", () => {
    // Arrange
    const kpis = {
      presentToday: 18,
      teamSize: 23,
      onLeaveToday: 2,
      notStartedToday: 3,
      attendancePct: 93.6,
      workingDaysSoFar: 13,
      lateStarts: 6,
      latePeople: 4,
      daysNoReport: 0,
    };

    // Act
    const tiles = kpiTiles(kpis);

    // Assert
    expect(tiles[0]).toMatchObject({ value: 18, total: 23, note: "2 on leave · 3 not started" });
    expect(tiles[1]).toMatchObject({ value: "94%", note: "working days so far: 13" });
    expect(tiles[2]).toMatchObject({ value: 6, tone: "warning", note: "4 people" });
    expect(tiles[3].tone).toBeUndefined();
    expect(kpiTiles({ ...kpis, attendancePct: null, latePeople: 1 })[1].value).toBe("—");
  });

  it("names marks and writes the hover text", () => {
    // Arrange
    const mark = {
      date: "2026-12-09",
      mark: "P",
      late: true,
      dayType: "Field work",
      startedAt: null,
      endedAt: null,
      workedMinutes: 500,
    };

    // Act / Assert
    expect(markLabel(mark)).toBe("Present · late start");
    expect(markLabel({ mark: null })).toBe("No mark");
    expect(cellTitle(mark)).toBe("Wed, 9 Dec · Present · late start · Field work · worked 8h 20m");
    expect(weekdayLetter(0)).toBe("S");
    expect(markByDate({ marks: [mark] })["2026-12-09"]).toBe(mark);
  });

  it("writes one CSV column per date plus totals", () => {
    // Arrange
    const dates = [{ date: "2026-12-01" }, { date: "2026-12-02" }];
    const row = {
      user: { name: "Asha", designation: "TBM", branch: "Pune" },
      marks: [{ date: "2026-12-01", mark: "HALF", late: true }],
      totals: {
        present: 0, half: 1, leave: 0, absent: 0, late: 1,
      },
    };

    // Act
    const columns = attendanceCsvColumns(dates);

    // Assert
    expect(columns.map((c) => c.label)).toEqual([
      "Person", "Designation", "HQ", "2026-12-01", "2026-12-02",
      "Present", "Half day", "Leave", "Absent", "Late",
    ]);
    expect(columns.map((c) => c.value(row))).toEqual([
      "Asha", "TBM", "Pune", "HALF*", "", 0, 1, 0, 0, 1,
    ]);
  });
});
