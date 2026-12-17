jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const { rows } = require("../../test/helpers/mockDb");
const repository = require("./userIdentity.repository");

beforeEach(() => {
  db.reset();
});

describe("userIdentity.repository findTaken", () => {
  it("looks among the live accounts of one company, ignoring the one being edited", async () => {
    // Arrange
    db.reset([rows({ username_taken: true, email_taken: false })]);

    // Act
    const taken = await repository.findTaken({
      companyId: 2, username: "Asha", email: "asha@globex.test", excludeUserId: 7,
    });

    // Assert
    expect(taken).toEqual({ usernameTaken: true, emailTaken: false });
    expect(db.calls[0].params).toEqual({
      companyId: 2, username: "Asha", email: "asha@globex.test", excludeUserId: 7,
    });
    const sql = db.calls[0].text;
    expect(sql).toContain("lower(u.username) = lower(@username::text)");
    expect(sql).toContain("u.email = @email::citext");
    expect(sql).toContain("NOT u.is_deleted");
    expect(sql).toContain("@companyId::int IS NULL AND u.company_id IS NULL");
    expect(sql).toContain("u.id <> @excludeUserId::int");
  });

  it("binds NULL for what is not checked, and answers 'free' when nothing matches", async () => {
    // Arrange
    db.reset([rows()]);

    // Act
    const taken = await repository.findTaken({ companyId: null, email: "o@workiya.test" });

    // Assert
    expect(taken).toEqual({ usernameTaken: false, emailTaken: false });
    expect(db.calls[0].params).toEqual({
      companyId: null, username: null, email: "o@workiya.test", excludeUserId: null,
    });
  });
});
