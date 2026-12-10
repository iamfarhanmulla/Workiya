jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const repository = require("./territory.repository");
const { rows, affected } = require("../../test/helpers/mockDb");

beforeEach(() => {
  db.reset();
});

describe("territory.repository branches", () => {
  it("lists live branches by name with their counts", async () => {
    // Arrange
    db.reset([rows({ id: 3 })]);

    // Act
    const list = await repository.listBranches(2);

    // Assert
    expect(list).toEqual([{ id: 3 }]);
    const { text, params } = db.calls[0];
    expect(text).toContain("AS area_count");
    expect(text).toContain("AS people_count");
    expect(text).toContain("AS client_count");
    expect(text).toContain("ORDER BY lower(b.name), b.id");
    expect(params).toEqual({ companyId: 2 });
  });

  it.each([
    [[rows({ id: 3 })], { id: 3 }],
    [[rows()], null],
  ])("finds one branch of the company", async (responses, expected) => {
    // Arrange
    db.reset(responses);

    // Act
    const result = await repository.findBranch(2, 3);

    // Assert
    expect(result).toEqual(expected);
    expect(db.calls[0].params).toEqual({ companyId: 2, id: 3 });
  });

  it("inserts an active branch by default", async () => {
    // Arrange
    db.reset([rows({ id: 3 })]);

    // Act
    const id = await repository.insertBranch(2, { name: "Nashik 1" }, 10);

    // Assert
    expect(id).toBe(3);
    expect(db.calls[0].params).toEqual({
      companyId: 2, userId: 10, name: "Nashik 1", state: null, isActive: true,
    });
  });

  it("inserts on the caller's transaction", async () => {
    // Arrange
    const tx = { query: jest.fn().mockResolvedValue(rows({ id: 4 })) };

    // Act
    const id = await repository.insertBranch(2, {
      name: "Pune", state: "MH", isActive: false,
    }, 10, tx);

    // Assert
    expect(id).toBe(4);
    expect(tx.query.mock.calls[0][1]).toMatchObject({ state: "MH", isActive: false });
    expect(db.query).not.toHaveBeenCalled();
  });

  it.each([
    [{ name: "Pune" }, { state: null, isActive: true }],
    [{ name: "Pune", state: "MH", isActive: false }, { state: "MH", isActive: false }],
  ])("updates a branch %p", async (branch, expected) => {
    // Arrange
    db.reset([affected(1)]);

    // Act
    const result = await repository.updateBranch(2, 3, branch, 10);

    // Assert
    expect(result).toBe(true);
    expect(db.calls[0].params).toEqual({
      companyId: 2, id: 3, userId: 10, name: "Pune", ...expected,
    });
  });

  it("soft-deletes a branch", async () => {
    // Arrange
    db.reset([affected(0)]);

    // Act
    const result = await repository.softDeleteBranch(2, 3, 10);

    // Assert
    expect(result).toBe(false);
    expect(db.calls[0].text).toContain("UPDATE branches SET is_deleted = true");
  });
});

describe("territory.repository areas", () => {
  it("lists every live area of the company with its people", async () => {
    // Arrange
    db.reset([rows({ id: 6 })]);

    // Act
    const list = await repository.listAreas(2);

    // Assert
    expect(list).toEqual([{ id: 6 }]);
    const { text, params } = db.calls[0];
    expect(text).toContain("json_agg(json_build_object('id', u.id");
    expect(text).toContain("JOIN branches b ON b.company_id = ar.company_id");
    expect(text).not.toContain("@branchId");
    expect(params).toEqual({ companyId: 2 });
  });

  it("filters areas by branch", async () => {
    // Arrange / Act
    await repository.listAreas(2, { branchId: 3 });

    // Assert
    expect(db.calls[0].text).toContain("AND ar.branch_id = @branchId");
    expect(db.calls[0].params).toEqual({ companyId: 2, branchId: 3 });
  });

  it.each([
    [[rows({ id: 6 })], { id: 6 }],
    [[rows()], null],
  ])("finds one area", async (responses, expected) => {
    // Arrange
    db.reset(responses);

    // Act
    const result = await repository.findArea(2, 6);

    // Assert
    expect(result).toEqual(expected);
    expect(db.calls[0].text).toContain("WHERE ar.id = @id AND ar.company_id = @companyId");
  });

  it("inserts a LOCAL, active area by default", async () => {
    // Arrange
    db.reset([rows({ id: 6 })]);

    // Act
    const id = await repository.insertArea(2, { branchId: 3, name: "Ozar" }, 10);

    // Assert
    expect(id).toBe(6);
    expect(db.calls[0].params).toEqual({
      companyId: 2,
      userId: 10,
      branchId: 3,
      name: "Ozar",
      areaType: "LOCAL",
      distanceKm: null,
      isActive: true,
    });
  });

  it("updates an area with every value it was given", async () => {
    // Arrange
    db.reset([affected(1)]);

    // Act
    const result = await repository.updateArea(2, 6, {
      branchId: 3, name: "Ozar", areaType: "DAY_TRIP", distanceKm: 25, isActive: false,
    }, 10);

    // Assert
    expect(result).toBe(true);
    expect(db.calls[0].params).toEqual({
      companyId: 2,
      id: 6,
      userId: 10,
      branchId: 3,
      name: "Ozar",
      areaType: "DAY_TRIP",
      distanceKm: 25,
      isActive: false,
    });
  });

  it("ends the area's people, then the area", async () => {
    // Arrange
    db.reset([affected(2), affected(1)]);

    // Act
    const result = await repository.softDeleteArea(2, 6, 10);

    // Assert
    expect(result).toBe(true);
    expect(db.calls[0].text).toContain("UPDATE area_assignments SET is_deleted = true");
    expect(db.calls[1].text).toContain("UPDATE areas SET is_deleted = true");
  });

  it("makes the area's people exactly the given ones", async () => {
    // Arrange
    const tx = { query: jest.fn().mockResolvedValue(affected(1)) };

    // Act
    await repository.setAreaPeople(2, 6, [30, 31], 10, tx);

    // Assert
    const [[remove, removeParams], [add]] = tx.query.mock.calls;
    expect(remove).toContain("AND NOT (user_id = ANY(@userIds::int[]))");
    expect(removeParams).toEqual({
      companyId: 2, areaId: 6, userIds: [30, 31], userId: 10,
    });
    expect(add).toContain("ON CONFLICT (area_id, user_id) WHERE NOT is_deleted DO NOTHING");
  });
});

describe("territory.repository syncAreaAssignments", () => {
  it.each([
    [{ areaIds: [6] }, "a.area_id = ANY(@areaIds::int[])", { areaIds: [6] }],
    [{ accountIds: [4] }, "a.id = ANY(@accountIds::int[])", { accountIds: [4] }],
    [{}, "AND TRUE", {}],
  ])("removes stale AREA assignments and adds missing ones for %p", async (scope, sql, bound) => {
    // Arrange
    db.reset([affected(1), affected(3)]);

    // Act
    const result = await repository.syncAreaAssignments(2, scope, 10);

    // Assert
    expect(result).toEqual({ added: 3, removed: 1 });
    const [removed, added] = db.calls;
    expect(removed.text).toContain("x.source = 'AREA'");
    expect(removed.text).toContain(sql);
    expect(added.text).toContain("SELECT a.company_id, a.id, aa.user_id, 'AREA'");
    expect(added.text).toContain(sql);
    expect(added.params).toEqual({ companyId: 2, userId: 10, ...bound });
  });
});

describe("territory.repository summary", () => {
  it("counts branches, areas by type and placed clients in one query", async () => {
    // Arrange
    db.reset([rows({ branches: 1, areas: 2 })]);

    // Act
    const result = await repository.summary(2);

    // Assert
    expect(result).toEqual({ branches: 1, areas: 2 });
    expect(db.calls[0].text).toContain("json_object_agg(area_type, n)");
    expect(db.calls[0].text).toContain("AS clients_placed");
    expect(db.calls[0].params).toEqual({ companyId: 2 });
  });
});
