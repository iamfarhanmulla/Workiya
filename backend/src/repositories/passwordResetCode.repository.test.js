jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const { rows, affected } = require("../../test/helpers/mockDb");
const repository = require("./passwordResetCode.repository");

const ENTRY = {
  userId: 30,
  companyId: 2,
  purpose: "RESET",
  codeHash: "$argon2id$hash",
  validMinutes: 10,
  ip: "10.0.0.7",
  userAgent: "jest",
  createdBy: 30,
};

beforeEach(() => {
  db.reset();
});

describe("passwordResetCode.repository", () => {
  it("retires the older live codes and stores the new one in one transaction", async () => {
    // Arrange
    db.reset([affected(1), rows({ id: 9 })]);

    // Act
    const id = await repository.replace(ENTRY);

    // Assert
    expect(id).toBe(9);
    expect(db.transactionLog()).toEqual(["BEGIN", "COMMIT"]);
    const [retire, insert] = db.statements();
    expect(retire.text).toContain("SET is_deleted = true");
    expect(retire.text).toContain("used_at IS NULL AND NOT is_deleted");
    expect(retire.params).toEqual({ userId: 30, purpose: "RESET" });
    expect(insert.text).toContain("now() + make_interval(mins => @validMinutes)");
    expect(insert.params).toMatchObject({ codeHash: "$argon2id$hash", validMinutes: 10 });
  });

  it("only finds an unused, unexpired code with tries left", async () => {
    // Arrange
    db.reset([rows({ id: 9, code_hash: "h", attempt_count: 2 })]);

    // Act
    const live = await repository.findLive(30, "RESET", 5);

    // Assert
    expect(live).toEqual({ id: 9, code_hash: "h", attempt_count: 2 });
    const [query] = db.statements();
    expect(query.text).toContain("expires_at > now()");
    expect(query.text).toContain("attempt_count < @maxAttempts");
    expect(query.params).toEqual({ userId: 30, purpose: "RESET", maxAttempts: 5 });
  });

  it("uses a code at most once", async () => {
    // Arrange
    db.reset([affected(1), affected(0)]);

    // Act
    const first = await repository.consume(db, 9);
    const second = await repository.consume(db, 9);

    // Assert
    expect([first, second]).toEqual([true, false]);
    expect(db.statements()[0].text).toContain("WHERE id = @id AND used_at IS NULL");
  });

  it("returns the new try count and whether a code was asked for recently", async () => {
    // Arrange
    db.reset([rows({ attempt_count: 3 }), rows({ recent: true })]);

    // Act
    const attempts = await repository.recordFailedAttempt(9);
    const recent = await repository.requestedWithin(30, "RESET", 60);

    // Assert
    expect(attempts).toBe(3);
    expect(recent).toBe(true);
    expect(db.statements()[1].text).toContain("now() - make_interval(secs => @seconds)");
  });
});
