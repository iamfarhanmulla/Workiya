jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const repository = require("./clientType.repository");
const { rows, affected } = require("../../test/helpers/mockDb");

beforeEach(() => {
  db.reset();
});

describe("clientType.repository reads", () => {
  it("lists active types in their order with client counts", async () => {
    // Arrange
    db.reset([rows({ id: 7 })]);

    // Act
    const list = await repository.listTypes(2);

    // Assert
    expect(list).toEqual([{ id: 7 }]);
    const { text, params } = db.calls[0];
    expect(text).toContain("AS client_count");
    expect(text).toContain("NOT t.is_deleted AND t.is_active");
    expect(text).toContain("ORDER BY t.sort_order, t.id");
    expect(params).toEqual({ companyId: 2 });
  });

  it("lists categories grouped by type on the caller's transaction", async () => {
    // Arrange
    const tx = { query: jest.fn().mockResolvedValue(rows({ id: 11 })) };

    // Act
    const list = await repository.listCategories(2, tx);

    // Assert
    expect(list).toEqual([{ id: 11 }]);
    expect(tx.query.mock.calls[0][0]).toContain("ORDER BY c.client_type_id, c.sort_order, c.id");
    expect(db.query).not.toHaveBeenCalled();
  });

  it.each([
    ["findType", "FROM client_types t", [rows({ id: 7 })], { id: 7 }],
    ["findType", "FROM client_types t", [rows()], null],
    ["findCategory", "FROM client_categories c", [rows({ id: 11 })], { id: 11 }],
    ["findCategory", "FROM client_categories c", [rows()], null],
  ])("%s reads one live row of the company", async (method, from, responses, expected) => {
    // Arrange
    db.reset(responses);

    // Act
    const result = await repository[method](2, 7);

    // Assert
    expect(result).toEqual(expected);
    expect(db.calls[0].text).toContain(from);
    expect(db.calls[0].params).toEqual({ companyId: 2, id: 7 });
  });
});

describe("clientType.repository types", () => {
  it("inserts a type last and returns its id", async () => {
    // Arrange
    db.reset([rows({ id: 8 })]);

    // Act
    const id = await repository.insertType(2, {
      code: "CHEMIST", singular: "Chemist", plural: "Chemists",
    }, 10);

    // Assert
    expect(id).toBe(8);
    expect(db.calls[0].text).toContain("COALESCE((SELECT max(sort_order) FROM client_types");
    expect(db.calls[0].params).toEqual({
      companyId: 2,
      userId: 10,
      code: "CHEMIST",
      singular: "Chemist",
      plural: "Chemists",
      icon: null,
    });
  });

  it.each([
    [1, true],
    [0, false],
  ])("updates the names and icon of a type (%p rows)", async (count, expected) => {
    // Arrange
    db.reset([affected(count)]);

    // Act
    const result = await repository.updateType(2, 7, {
      singular: "Doctor", plural: "Doctors", icon: "stethoscope",
    }, 10);

    // Assert
    expect(result).toBe(expected);
    expect(db.calls[0].params).toEqual({
      companyId: 2, id: 7, userId: 10, singular: "Doctor", plural: "Doctors", icon: "stethoscope",
    });
  });

  it("deletes a type's categories, then the type, in one transaction", async () => {
    // Arrange
    db.reset([affected(3), affected(1)]);

    // Act
    const result = await repository.softDeleteType(2, 7, 10);

    // Assert
    expect(result).toBe(true);
    expect(db.transactionLog()).toEqual(["BEGIN", "COMMIT"]);
    const [categories, type] = db.statements();
    expect(categories.text).toContain("UPDATE client_categories SET is_deleted = true");
    expect(categories.text).toContain("WHERE client_type_id = @id");
    expect(type.text).toContain("UPDATE client_types SET is_deleted = true");
    expect(type.params).toEqual({ companyId: 2, id: 7, userId: 10 });
  });

  it("reports a type that was already gone", async () => {
    // Arrange
    db.reset([affected(0), affected(0)]);

    // Act
    const result = await repository.softDeleteType(2, 7, 10);

    // Assert
    expect(result).toBe(false);
  });
});

describe("clientType.repository categories", () => {
  it("inserts a category last within its type", async () => {
    // Arrange
    db.reset([rows({ id: 11 })]);

    // Act
    const id = await repository.insertCategory(2, 7, { name: "VIP" }, 10);

    // Assert
    expect(id).toBe(11);
    expect(db.calls[0].text).toContain("WHERE client_type_id = @clientTypeId AND NOT is_deleted");
    expect(db.calls[0].params).toEqual({
      companyId: 2, clientTypeId: 7, userId: 10, name: "VIP", visitsPerMonth: null, color: null,
    });
  });

  it("inserts on the caller's transaction", async () => {
    // Arrange
    const tx = { query: jest.fn().mockResolvedValue(rows({ id: 12 })) };

    // Act
    const id = await repository.insertCategory(2, 7, {
      name: "A", visitsPerMonth: 2, color: "indigo",
    }, 10, tx);

    // Assert
    expect(id).toBe(12);
    expect(tx.query.mock.calls[0][1]).toMatchObject({ visitsPerMonth: 2, color: "indigo" });
    expect(db.query).not.toHaveBeenCalled();
  });

  it.each([
    [1, true],
    [0, false],
  ])("updates a category (%p rows)", async (count, expected) => {
    // Arrange
    db.reset([affected(count)]);

    // Act
    const result = await repository.updateCategory(2, 11, { name: "VIP", visitsPerMonth: 4 }, 10);

    // Assert
    expect(result).toBe(expected);
    expect(db.calls[0].params).toEqual({
      companyId: 2, id: 11, userId: 10, name: "VIP", visitsPerMonth: 4, color: null,
    });
  });

  it("soft-deletes a category", async () => {
    // Arrange
    db.reset([affected(1)]);

    // Act
    const result = await repository.softDeleteCategory(2, 11, 10);

    // Assert
    expect(result).toBe(true);
    expect(db.calls[0].text).toContain("UPDATE client_categories SET is_deleted = true");
    expect(db.calls[0].params).toEqual({ companyId: 2, id: 11, userId: 10 });
  });
});
