import {
  CSV_COLUMNS, NO_FILTERS, toQuery, travelText, unflaggedIds, visitsText,
} from "./reportsQuery";

const TODAY = new Date(2026, 11, 17);

describe("reportsQuery", () => {
  it("sends only the filters that are set", () => {
    // Act
    const plain = toQuery("TO_REVIEW", NO_FILTERS, 1, TODAY);
    const full = toQuery("ALL", {
      search: " priya ", range: "any", branchId: 3, dayTypeId: 2, flagged: true,
    }, 2, TODAY);

    // Assert
    expect(plain).toEqual({
      tab: "TO_REVIEW", dateFrom: "2026-12-11", dateTo: "2026-12-17", page: 1, pageSize: 15,
    });
    expect(full).toEqual({
      tab: "ALL", page: 2, pageSize: 15, search: "priya", branchId: 3, dayTypeId: 2, flagged: true,
    });
  });

  it("starts the selection with the unflagged reports", () => {
    // Act / Assert
    expect(unflaggedIds([{ id: 1, flags: [] }, { id: 2, flags: [{ code: "LATE" }] }, { id: 3 }]))
      .toEqual([1, 3]);
    expect(unflaggedIds()).toEqual([]);
  });

  it("writes the visits and travel cells", () => {
    // Act / Assert
    expect(visitsText({ visits: { done: 10, planned: 9, plannedDone: 8 } })).toBe("10 · 8/9 plan");
    expect(visitsText({ visits: { done: 0, planned: 0 }, dayType: { visitsExpected: false } }))
      .toBe("—");
    expect(visitsText({ visits: { done: 0, planned: 0 }, dayType: { visitsExpected: true } }))
      .toBe("0");
    expect(travelText({ km: 42.6, travelMode: { name: "Bike" } })).toBe("42.6 km · Bike");
    expect(travelText({ km: null, travelMode: null })).toBe("—");
  });

  it("puts every field in the CSV columns", () => {
    // Arrange
    const day = {
      date: "2026-12-16",
      user: { name: "Priya", designation: "TBM", branch: "Thane" },
      dayType: { name: "Field work" },
      status: "SUBMITTED",
      workedMinutes: 568,
      visits: {
        done: 10, planned: 9, plannedDone: 8, extra: 2,
      },
      km: 42.6,
      travelMode: { name: "Bike" },
      flags: [{ code: "LATE", text: "Started late" }],
      submittedAt: "2026-12-16T13:12:00Z",
    };

    // Act
    const values = CSV_COLUMNS.map((c) => c.value(day));

    // Assert
    expect(values).toEqual([
      "2026-12-16", "Priya", "TBM", "Thane", "Field work", "SUBMITTED", "9h 28m", 10, 9, 8, 2,
      42.6, "Bike", "Started late", "2026-12-16T13:12:00Z",
    ]);
    expect(CSV_COLUMNS[6].value({ workedMinutes: null })).toBe("");
  });
});
