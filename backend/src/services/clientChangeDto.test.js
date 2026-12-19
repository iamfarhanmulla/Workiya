const dto = require("./clientChangeDto");

describe("clientChangeDto", () => {
  it("maps a request row", () => {
    // Arrange
    const row = {
      id: 9,
      request_type: "NEW",
      status: "PENDING",
      source: "VISIT",
      account_id: 50,
      client_name: "Delta",
      client_type_id: 1,
      client_type_name: "Shop",
      category_id: null,
      category_name: null,
      area_id: 7,
      area_name: "Hill",
      list_status: "PENDING",
      is_active: true,
      requested_by: 30,
      requester_name: "Eve",
      changes: { name: "Delta" },
      reason: "New shop",
      duplicate_hint: [{ id: 4, name: "Alpha", reason: "SAME_PHONE" }],
      visit_count: 2,
      planned_count: 0,
      created_at: "2026-12-19T05:00:00Z",
      age_days: 1,
    };

    // Act
    const result = dto.toRequestDto(row);

    // Assert
    expect(result).toEqual({
      id: 9,
      type: "NEW",
      status: "PENDING",
      source: "VISIT",
      client: {
        id: 50,
        name: "Delta",
        clientTypeId: 1,
        clientTypeName: "Shop",
        categoryId: null,
        categoryName: null,
        areaId: 7,
        areaName: "Hill",
        listStatus: "PENDING",
        isActive: true,
      },
      requestedBy: { id: 30, name: "Eve" },
      changes: { name: "Delta" },
      reason: "New shop",
      removalReason: null,
      duplicateOf: null,
      candidates: [{ id: 4, name: "Alpha", reason: "SAME_PHONE" }],
      possibleDuplicate: true,
      visitCount: 2,
      plannedVisits: { count: 0, firstDate: null },
      sentAt: "2026-12-19T05:00:00.000Z",
      ageDays: 1,
      decidedBy: null,
      decidedAt: null,
      decisionNote: null,
      appliedFields: null,
      activityId: null,
      location: null,
      needsLook: false,
    });
  });

  it("counts by status and by type", () => {
    // Act
    const statuses = dto.statusCounts([{ status: "PENDING", n: 2 }, { status: "MERGED", n: 1 }]);
    const types = dto.typeCounts([{ request_type: "EDIT", n: 3 }]);

    // Assert
    expect(statuses).toEqual({
      PENDING: 2,
      APPROVED: 0,
      PARTLY_APPROVED: 0,
      REJECTED: 0,
      MERGED: 1,
      WITHDRAWN: 0,
      ALL: 3,
    });
    expect(types).toEqual({
      NEW: 0, EDIT: 3, REMOVE: 0, LOCATION: 0, ALL: 3,
    });
  });

  it("maps a missing client to null", () => {
    // Act / Assert
    expect(dto.toClientDto(null)).toBeNull();
  });
});
