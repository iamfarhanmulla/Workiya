jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const repository = require("./designation.repository");
const { rows, affected } = require("../../test/helpers/mockDb");

beforeEach(() => {
  db.reset();
});

describe("designation.repository reads", () => {
  it("lists live designations top first with how many people hold each", async () => {
    // Arrange
    db.reset([rows({ id: 4 }, { id: 5 })]);

    // Act
    const list = await repository.list(2);

    // Assert
    expect(list).toEqual([{ id: 4 }, { id: 5 }]);
    const { text, params } = db.calls[0];
    expect(text).toContain("AS people_count");
    expect(text).toContain("d.company_id = @companyId AND NOT d.is_deleted ORDER BY d.level, d.id");
    expect(params).toEqual({ companyId: 2 });
  });

  it("lists on the caller's transaction", async () => {
    // Arrange
    const tx = { query: jest.fn().mockResolvedValue(rows()) };

    // Act
    await repository.list(2, tx);

    // Assert
    expect(tx.query).toHaveBeenCalledTimes(1);
    expect(db.query).not.toHaveBeenCalled();
  });

  it.each([
    [[rows({ id: 5 })], { id: 5 }],
    [[rows()], null],
  ])("finds one designation of the company", async (responses, expected) => {
    // Arrange
    db.reset(responses);

    // Act
    const result = await repository.findById(2, 5);

    // Assert
    expect(result).toEqual(expected);
    expect(db.calls[0].text).toContain("WHERE d.id = @id AND d.company_id = @companyId");
    expect(db.calls[0].params).toEqual({ companyId: 2, id: 5 });
  });
});

describe("designation.repository writes", () => {
  it("adds a designation at the bottom and returns its id", async () => {
    // Arrange
    db.reset([rows({ id: 9 })]);

    // Act
    const id = await repository.insert(2, { name: "ASM", accessRole: "MANAGER" }, 10);

    // Assert
    expect(id).toBe(9);
    expect(db.calls[0].text).toContain("COALESCE((SELECT max(level) FROM designations");
    expect(db.calls[0].params).toEqual({
      companyId: 2, name: "ASM", accessRole: "MANAGER", userId: 10,
    });
  });

  it.each([
    [1, true],
    [0, false],
  ])("updates a live designation (%p rows)", async (count, expected) => {
    // Arrange
    db.reset([affected(count)]);

    // Act
    const result = await repository.update(2, 5, { name: "ASM", accessRole: "MANAGER" }, 10);

    // Assert
    expect(result).toBe(expected);
    expect(db.calls[0].text).toContain("SET name = @name, access_role = @accessRole");
    expect(db.calls[0].params).toEqual({
      companyId: 2, id: 5, name: "ASM", accessRole: "MANAGER", userId: 10,
    });
  });

  it("sets each level from the position in one statement", async () => {
    // Arrange
    db.reset([affected(3)]);

    // Act
    const count = await repository.reorder(2, [5, 4, 6], 10);

    // Assert
    expect(count).toBe(3);
    expect(db.calls[0].text).toContain("unnest(@ids::int[]) WITH ORDINALITY AS o (id, position)");
    expect(db.calls[0].params).toEqual({ companyId: 2, ids: [5, 4, 6], userId: 10 });
  });

  it.each([
    [1, true],
    [0, false],
  ])("soft-deletes a designation (%p rows)", async (count, expected) => {
    // Arrange
    db.reset([affected(count)]);

    // Act
    const result = await repository.softDelete(2, 5, 10);

    // Assert
    expect(result).toBe(expected);
    expect(db.calls[0].text).toContain("SET is_deleted = true");
    expect(db.calls[0].params).toEqual({ companyId: 2, id: 5, userId: 10 });
  });
});
