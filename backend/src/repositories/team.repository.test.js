jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const repository = require("./team.repository");
const { rows, affected } = require("../../test/helpers/mockDb");

beforeEach(() => {
  db.reset();
});

describe("team.repository reads", () => {
  it("reads role, state and designation level of some people", async () => {
    // Arrange
    db.reset([rows({ id: 22, role_code: "MANAGER" })]);

    // Act
    const people = await repository.peopleBasics(2, [22]);

    // Assert
    expect(people).toEqual([{ id: 22, role_code: "MANAGER" }]);
    const { text, params } = db.calls[0];
    expect(text).toContain("d.level AS designation_level");
    expect(text).toContain("u.id = ANY(@ids::int[]) AND NOT u.is_deleted");
    expect(params).toEqual({ companyId: 2, ids: [22] });
  });

  it("skips the database for no people", async () => {
    // Arrange / Act
    const people = await repository.peopleBasics(2, []);

    // Assert
    expect(people).toEqual([]);
    expect(db.calls).toHaveLength(0);
  });

  it.each([
    [affected(1), true],
    [affected(0), false],
  ])("tells whether someone is below a manager", async (response, expected) => {
    // Arrange
    db.reset([response]);

    // Act
    const result = await repository.isBelow(2, 21, 30);

    // Assert
    expect(result).toBe(expected);
    expect(db.calls[0].text).toContain("FROM user_team(@companyId, @managerId)");
    expect(db.calls[0].params).toEqual({ companyId: 2, managerId: 21, userId: 30 });
  });

  it.each(["branches", "areas"])("counts known %s of the company", async (table) => {
    // Arrange
    db.reset([rows({ n: 2 })]);

    // Act
    const n = await repository.countKnown(2, table, [3, 4]);

    // Assert
    expect(n).toBe(2);
    expect(db.calls[0].text).toContain(`FROM ${table}`);
    expect(db.calls[0].params).toEqual({ companyId: 2, ids: [3, 4] });
  });

  it("refuses to put any other table name into SQL", async () => {
    // Arrange / Act
    const run = repository.countKnown(2, "users; DROP TABLE users", [1]);

    // Assert
    await expect(run).rejects.toThrow("is not allowed");
    expect(db.calls).toHaveLength(0);
  });

  it("counts nothing for no ids", async () => {
    // Arrange / Act
    const n = await repository.countKnown(2, "areas", []);

    // Assert
    expect(n).toBe(0);
    expect(db.calls).toHaveLength(0);
  });

  it.each([
    [[rows({ access_role: "MANAGER" })], "MANAGER"],
    [[rows()], null],
  ])("reads the access of a designation", async (responses, expected) => {
    // Arrange
    db.reset(responses);

    // Act
    const access = await repository.designationAccess(2, 8);

    // Assert
    expect(access).toBe(expected);
    expect(db.calls[0].params).toEqual({ companyId: 2, id: 8 });
  });

  it("lists admins, managers and employees for the tree", async () => {
    // Arrange
    db.reset([rows({ id: 30 })]);

    // Act
    const team = await repository.listTeam(2);

    // Assert
    expect(team).toEqual([{ id: 30 }]);
    const { text, params } = db.calls[0];
    expect(text).toContain("r.code IN (@admin, @manager, @employee)");
    expect(text).toContain("ORDER BY d.level NULLS LAST");
    expect(params).toEqual({
      companyId: 2, admin: "ADMIN", manager: "MANAGER", employee: "EMPLOYEE",
    });
  });
});

describe("team.repository writes", () => {
  it("makes a person's areas exactly the given ones", async () => {
    // Arrange / Act
    await repository.setUserAreas(2, 30, [4, 5], 10);

    // Assert
    const [remove, add] = db.calls;
    expect(remove.text).toContain("AND NOT (area_id = ANY(@areaIds::int[]))");
    expect(add.text).toContain("FROM unnest(@areaIds::int[]) AS x (area_id)");
    expect(add.params).toEqual({
      companyId: 2, userId: 30, areaIds: [4, 5], actorId: 10,
    });
  });

  it("moves areas, hand-made clients, open visits and reports to the replacement", async () => {
    // Arrange
    const tx = {
      query: jest.fn()
        .mockResolvedValueOnce(affected(1))
        .mockResolvedValueOnce(affected(2))
        .mockResolvedValueOnce(affected(3))
        .mockResolvedValueOnce(affected(4)),
    };

    // Act
    const counts = await repository.takeOver(2, 30, 23, 10, tx);

    // Assert
    expect(counts).toEqual({
      areas: 1, clients: 2, visits: 3, reports: 4,
    });
    const texts = tx.query.mock.calls.map(([text]) => text);
    expect(texts[0]).toContain("INSERT INTO area_assignments");
    expect(texts[1]).toContain("AND source = 'MANUAL'");
    expect(texts[2]).toContain("status IN ('Pending', 'InProgress')");
    expect(texts[3]).toContain("UPDATE users SET manager_id = @toId");
    expect(tx.query.mock.calls[3][1]).toEqual({
      companyId: 2, fromId: 30, toId: 23, actorId: 10,
    });
  });
});
