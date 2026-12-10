jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const repository = require("./clientImport.repository");
const { rows } = require("../../test/helpers/mockDb");

beforeEach(() => {
  db.reset();
});

describe("clientImport.repository", () => {
  it("builds type|name|area keys of clients with these names", async () => {
    // Arrange
    db.reset([rows(
      { client_type_id: 7, name: "dr. a", area_id: 6 },
      { client_type_id: null, name: "dr. b", area_id: null },
    )]);

    // Act
    const keys = await repository.existingKeys(2, ["dr. a", "dr. b"]);

    // Assert
    expect([...keys]).toEqual(["7|dr. a|6", "|dr. b|"]);
    const { text, params } = db.calls[0];
    expect(text).toContain("lower(name) = ANY(@names::text[])");
    expect(params).toEqual({ companyId: 2, names: ["dr. a", "dr. b"] });
  });

  it("skips the database for no names or no rows", async () => {
    // Arrange / Act
    const keys = await repository.existingKeys(2, []);
    const ids = await repository.insertMany(2, [], 10);

    // Assert
    expect(keys.size).toBe(0);
    expect(ids).toEqual([]);
    expect(db.calls).toHaveLength(0);
  });

  it("inserts a whole batch in one statement and returns the new ids", async () => {
    // Arrange
    db.reset([rows({ id: 100 }, { id: 101 })]);
    const records = [{ name: "Dr. A" }, { name: "Dr. B" }];

    // Act
    const ids = await repository.insertMany(2, records, 10);

    // Assert
    expect(ids).toEqual([100, 101]);
    const { text, params } = db.calls[0];
    expect(text).toContain("FROM jsonb_to_recordset(@rows::jsonb)");
    expect(params).toEqual({ companyId: 2, userId: 10, rows: JSON.stringify(records) });
  });

  it("inserts on the caller's transaction", async () => {
    // Arrange
    const tx = { query: jest.fn().mockResolvedValue(rows({ id: 100 })) };

    // Act
    const ids = await repository.insertMany(2, [{ name: "Dr. A" }], 10, tx);

    // Assert
    expect(ids).toEqual([100]);
    expect(db.query).not.toHaveBeenCalled();
  });
});
