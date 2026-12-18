const {
  toClient, toDayTypeOfRow, toComment, toHistory, centresMap,
} = require("./tourProgram.dto");

describe("tourProgram.dto", () => {
  it("maps a client row, filling unknown values with null", () => {
    // Act
    const full = toClient({
      id: 1,
      name: "Alpha",
      type_name: "Shop",
      type_code: "SHOP",
      type_plural: "Shops",
      type_sort: 1,
      category: "A",
      category_id: 5,
      category_sort: 2,
      category_color: "teal",
      visits_each: 2,
      area_id: 7,
      area_name: "Hill",
      needed: 2,
      assigned: true,
    });
    const bare = toClient({ id: 2, name: "Beta" });

    // Assert
    expect(full).toMatchObject({
      typeCode: "SHOP", categoryColor: "teal", needed: 2, assigned: true, areaName: "Hill",
    });
    expect(bare).toMatchObject({
      typeName: null, categoryId: null, needed: null, assigned: false, areaId: null,
    });
  });

  it("maps day types, comments and area centres", () => {
    // Act
    const type = toDayTypeOfRow({
      day_type_id: 1, dt_name: "Meeting", dt_counts_as: "PRESENT", dt_sort_order: 2,
    });
    const comment = toComment({
      id: 3, work_date: "2027-01-04", body: "Ok", created_by: 20, created_at: null, by_json: null,
    }, 20);
    const centres = centresMap([
      { id: 1, latitude: 12.5, longitude: 77.5 }, { id: 2, latitude: null, longitude: null },
    ]);

    // Assert
    expect(type).toEqual({
      id: 1,
      code: null,
      name: "Meeting",
      icon: null,
      countsAs: "PRESENT",
      visitsExpected: false,
      locationNeeded: false,
      shownToReps: false,
      sortOrder: 2,
    });
    expect(comment).toEqual({
      id: 3, date: "2027-01-04", body: "Ok", by: null, at: null, canDelete: true,
    });
    expect([...centres.keys()]).toEqual([1]);
  });

  it("collapses consecutive day saves by the same person", () => {
    // Arrange
    const at = new Date("2026-12-20T10:00:00Z");
    const rows = [
      { event: "SENT", created_at: at, by_json: { id: 30 } },
      {
        event: "DAY_SAVED", created_at: at, by_json: { id: 30 }, work_date: "2027-01-05",
      },
      {
        event: "DAY_SAVED", created_at: at, by_json: { id: 30 }, work_date: "2027-01-04",
      },
      {
        event: "DAY_SAVED", created_at: at, by_json: { id: 30 }, work_date: "2027-01-03",
      },
      {
        event: "CREATED", created_at: at, by_json: null, note: "x",
      },
    ];

    // Act
    const history = toHistory(rows);

    // Assert
    expect(history.map((h) => h.event)).toEqual(["SENT", "DAY_SAVED", "CREATED"]);
    expect(history[1]).toMatchObject({ note: "3 days edited", date: null });
    expect(history[0]).toEqual({
      event: "SENT", at: at.toISOString(), by: { id: 30 }, note: null, date: null,
    });
  });
});
