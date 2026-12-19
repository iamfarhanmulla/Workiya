import {
  approveToast, canPick, kpiTiles, mergePeople, NO_FILTERS, tabCount, toQuery,
} from "./queueModel";

const KPIS = {
  waiting: 14,
  waitingByType: { NEW: 8, EDIT: 3, REMOVE: 3 },
  over3Days: 5,
  oldestDays: 6,
  oldestNames: ["Kiran Shetty"],
  possibleDuplicates: 2,
  doneThisMonth: { approved: 38, rejected: 4 },
};

describe("queueModel", () => {
  it("builds the query for a tab and the filters", () => {
    // Arrange
    const filters = {
      ...NO_FILTERS, search: " Asha ", userId: 4, duplicatesOnly: true,
    };
    // Act
    const changes = toQuery("EDIT", filters, 2);
    const done = toQuery("DONE", NO_FILTERS, 1);
    // Assert
    expect(changes).toEqual({
      status: "PENDING",
      type: "EDIT",
      userId: 4,
      duplicatesOnly: "true",
      search: "Asha",
      page: 2,
      pageSize: 15,
    });
    expect(done).toEqual({ status: "DONE", page: 1, pageSize: 15 });
  });

  it("counts the tabs from the KPIs, Done only while it is open", () => {
    // Arrange
    const data = { kpis: KPIS, counts: { ALL: 42 } };
    // Act
    const counts = ["WAITING", "NEW", "REMOVE", "DONE"].map((k) => tabCount(k, data, "WAITING"));
    // Assert
    expect(counts).toEqual([14, 8, 3, null]);
    expect(tabCount("DONE", data, "DONE")).toBe(42);
  });

  it("leaves possible duplicates and decided requests out of bulk approve", () => {
    // Arrange
    const rows = [
      { status: "PENDING", possibleDuplicate: false },
      { status: "PENDING", possibleDuplicate: true },
      { status: "APPROVED", possibleDuplicate: false },
    ];
    // Act
    const picks = rows.map(canPick);
    // Assert
    expect(picks).toEqual([true, false, false]);
  });

  it("writes the KPI tiles and the bulk approve answer", () => {
    // Arrange / Act
    const tiles = kpiTiles(KPIS);
    const toast = approveToast({ approved: 3, skipped: [{ id: 9, reason: "POSSIBLE_DUPLICATE" }] });
    // Assert
    expect(tiles.map((t) => t.value)).toEqual([14, 5, 2, 42]);
    expect(tiles[0].note).toBe("8 new · 3 changes · 3 removals");
    expect(tiles[1].note).toBe("Oldest: 6 days (Kiran Shetty)");
    expect(toast).toEqual({ message: "Approved 3. 1 could not be approved.", type: "warning" });
  });

  it("keeps every person seen so far for the person filter", () => {
    // Arrange
    const known = [{ id: 2, name: "Zoya" }];
    // Act
    const people = mergePeople(known, [{ requestedBy: { id: 1, name: "Asha" } }]);
    // Assert
    expect(people.map((p) => p.name)).toEqual(["Asha", "Zoya"]);
  });
});
