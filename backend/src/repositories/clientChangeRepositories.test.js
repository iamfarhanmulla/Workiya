/* eslint-disable @stylistic/max-len -- readable one-line expectations */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const { rows, affected } = require("../../test/helpers/mockDb");
const data = require("./clientChangeData.repository");
const requests = require("./clientChangeRequest.repository");
const queue = require("./clientChangeQueue.repository");
const info = require("./clientChangeInfo.repository");
const fieldVisit = require("./fieldVisit.repository");

const TARGET = { companyId: 2, accountId: 4, userId: 20 };

beforeEach(() => db.reset());

describe("clientChangeData.repository", () => {
  it("sets only known fields, with custom fields as JSON", async () => {
    // Arrange
    db.reset([affected(1)]);

    // Act
    const changed = await data.applyFields(db, TARGET, { phoneNumber: "9", extraFields: { tier: "A" }, bogus: 1 });
    const none = await data.applyFields(db, TARGET, {});

    // Assert
    const [call] = db.statements();
    expect(changed).toBe(1);
    expect(none).toBe(0);
    expect(call.text).toMatch(/SET phone_number = @phoneNumber, extra_fields = @extraFields::jsonb/);
    expect(call.params).toMatchObject({ phoneNumber: "9", extraFields: "{\"tier\":\"A\"}" });
    expect(db.statements()).toHaveLength(1);
  });

  it("writes a waiting client and returns its id", async () => {
    // Arrange
    db.reset([rows({ id: 50 })]);

    // Act
    const id = await data.insertPending(db, 2, { name: "Delta", extraFields: {} }, 30);

    // Assert
    expect(id).toBe(50);
    expect(db.statements()[0].text).toMatch(/'PENDING'/);
    expect(db.statements()[0].params).toMatchObject({ name: "Delta", extraFields: null, phoneNumber: null });
  });

  it("retires a client: off, future visits cancelled, out of future plan days", async () => {
    // Arrange
    db.reset([affected(1), affected(2), affected(1)]);

    // Act
    const result = await data.retire(db, TARGET);

    // Assert
    expect(result).toEqual({ cancelled: 2, planDays: 1 });
    expect(db.statements()[1].text).toMatch(/status = 'Cancelled'/);
    expect(db.statements()[2].text).toMatch(/tour_program_day_clients/);
  });

  it("merges visits, assignments and plan days into the kept client", async () => {
    // Arrange
    db.reset([affected(3)]);

    // Act
    const moved = await data.mergeInto(db, TARGET, 7);

    // Assert
    expect(moved).toBe(3);
    expect(db.statements().map((s) => s.text.match(/UPDATE (\w+)/)[1])).toEqual(["activities", "account_assignments", "tour_program_day_clients"]);
  });
});

describe("clientChangeRequest / queue repositories", () => {
  it("stores a request with JSON values", async () => {
    // Arrange
    db.reset([rows({ id: 9 })]);

    // Act
    const id = await requests.insert(db, {
      companyId: 2, type: "NEW", accountId: 50, userId: 30, source: "VISIT", changes: { name: "D" }, duplicateHint: [{ id: 4 }],
    });

    // Assert
    expect(id).toBe(9);
    expect(db.statements()[0].params).toMatchObject({ changes: "{\"name\":\"D\"}", duplicateHint: "[{\"id\":4}]", reason: null });
  });

  it("filters the queue by team, status and search", async () => {
    // Arrange
    db.reset([rows(), rows({ n: 0 }), rows()]);

    // Act
    await queue.list(2, { teamManagerId: 20, exceptUserId: 20 }, {
      status: "DONE", type: "EDIT", duplicatesOnly: true, search: "al", page: 2, pageSize: 15,
    });

    // Assert
    const [page, , byType] = db.statements();
    expect(page.text).toMatch(/user_team\(@companyId::int/);
    expect(page.text).toMatch(/r\.status IN \('APPROVED'/);
    expect(page.text).toMatch(/r\.request_type = @type/);
    expect(page.text).toMatch(/jsonb_array_length/);
    expect(page.params).toMatchObject({ offset: 15, search: "%al%", exceptUserId: 20 });
    expect(byType.text).not.toMatch(/r\.request_type = @type/);
  });

  it("reads one's own requests with counts", async () => {
    // Arrange
    db.reset([rows({ id: 9 }), rows({ n: 1 }), rows({ status: "PENDING", n: 1 })]);

    // Act
    const result = await requests.listMine(2, 30, { status: "PENDING", page: 1, pageSize: 15 });

    // Assert
    expect(result).toEqual({ rows: [{ id: 9 }], total: 1, counts: [{ status: "PENDING", n: 1 }] });
    expect(db.statements()[0].text).toMatch(/r\.status = @status/);
  });

  it("counts waiting requests and decides a status", async () => {
    // Arrange
    db.reset([rows({ n: 4 })]);

    // Act
    const n = await queue.pendingCount(2, { exceptUserId: 10 });
    await requests.setStatus(db, {
      companyId: 2, id: 9, status: "APPROVED", userId: 20, appliedFields: ["name"],
    });

    // Assert
    expect(n).toBe(4);
    expect(db.statements()[1].params).toMatchObject({ decided: true, appliedFields: "[\"name\"]", note: null });
  });
});

describe("clientChangeInfo / fieldVisit repositories", () => {
  it("maps names of ids by kind", async () => {
    // Arrange
    db.reset([rows({ kind: "categories", id: 5, name: "A" }, { kind: "areas", id: 7, name: "Hill" })]);

    // Act
    const maps = await info.labels(2, { categories: [5], areas: [7] });

    // Assert
    expect(maps.categories.get(5)).toBe("A");
    expect(maps.areas.get(7)).toBe("Hill");
    expect(maps.types.size).toBe(0);
  });

  it("skips the category lookup without a category", async () => {
    // Act / Assert
    expect(await info.categoryVisits(2, null)).toBeNull();
    expect(db.statements()).toHaveLength(0);
  });

  it("finds an open visit today", async () => {
    // Arrange
    db.reset([rows({ found: true })]);

    // Act / Assert
    expect(await fieldVisit.openToday(2, 30, 4)).toBe(true);
    expect(db.statements()[0].text).toMatch(/now\(\) AT TIME ZONE c\.time_zone/);
  });
});
