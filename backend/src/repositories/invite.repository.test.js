jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const { rows } = require("../../test/helpers/mockDb");
const repository = require("./invite.repository");

beforeEach(() => {
  db.reset();
});

describe("invite.repository findEmailOwner", () => {
  it("looks for the email inside one company only", async () => {
    // Arrange
    db.reset([rows({ id: 9, pending_invite: true })]);

    // Act
    const owner = await repository.findEmailOwner(2, "Eve@Globex.test");

    // Assert
    expect(owner).toEqual({ id: 9, pendingInvite: true });
    expect(db.calls[0].params).toEqual({ companyId: 2, email: "Eve@Globex.test" });
    expect(db.calls[0].text)
      .toContain("WHERE u.company_id = @companyId AND u.email = @email AND NOT u.is_deleted");
  });

  it("answers null when nobody in the company has it", async () => {
    // Arrange
    db.reset([rows()]);

    // Act
    const owner = await repository.findEmailOwner(2, "new@globex.test");

    // Assert
    expect(owner).toBeNull();
  });
});

describe("invite.repository findPending", () => {
  it("includes the company code and username the invite email states", async () => {
    // Arrange
    db.reset([rows({
      id: 51,
      company_id: 2,
      manager_id: null,
      email: "new@globex.test",
      username: "new@globex.test",
      first_name: "Nia",
      last_name: "",
      role_code: "EMPLOYEE",
      role_name: "Employee",
      company_name: "Globex",
      company_key: "globex",
    })]);

    // Act
    const pending = await repository.findPending({ id: 10, companyId: 2, roleCode: "ADMIN" }, 51);

    // Assert
    expect(pending).toMatchObject({
      id: 51, companyCode: "globex", username: "new@globex.test", companyName: "Globex",
    });
    expect(db.calls[0].text).toContain("c.key AS company_key");
  });
});
