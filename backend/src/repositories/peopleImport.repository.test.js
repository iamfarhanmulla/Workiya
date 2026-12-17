jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());

const db = require("../config/db");
const { rows } = require("../../test/helpers/mockDb");
const repository = require("./peopleImport.repository");

beforeEach(() => {
  db.reset();
});

describe("peopleImport.repository existingIdentities", () => {
  it("finds the file's emails used in the company as an email or a username", async () => {
    // Arrange
    db.reset([rows(
      { email: "eve@globex.test", username: "eve" },
      { email: "other@globex.test", username: "sam@globex.test" },
      { email: null, username: "x" },
    )]);

    // Act
    const taken = await repository.existingIdentities(2, ["Eve@Globex.test", "sam@globex.test"]);

    // Assert
    expect(taken.emails).toEqual(new Set(["eve@globex.test"]));
    expect(taken.usernames).toEqual(new Set(["sam@globex.test"]));
    expect(db.calls[0].params).toEqual({
      companyId: 2,
      emails: ["Eve@Globex.test", "sam@globex.test"],
      lowered: ["eve@globex.test", "sam@globex.test"],
    });
    expect(db.calls[0].text).toContain("WHERE company_id = @companyId AND NOT is_deleted");
  });

  it("asks nothing for an empty file", async () => {
    // Act
    const taken = await repository.existingIdentities(2, []);

    // Assert
    expect(taken).toEqual({ emails: new Set(), usernames: new Set() });
    expect(db.calls).toHaveLength(0);
  });
});

describe("peopleImport.repository findNotSent", () => {
  it("returns each waiting invite with the company code and username for the email", async () => {
    // Arrange
    db.reset([rows({
      id: 5,
      company_id: 2,
      manager_id: null,
      email: "a@globex.test",
      username: "a@globex.test",
      first_name: "A",
      last_name: "",
      role_code: "EMPLOYEE",
      role_name: "Employee",
      company_name: "Globex",
      company_key: "globex",
    })]);

    // Act
    const [pending] = await repository.findNotSent({ id: 1, roleCode: "SUPER_ADMIN" }, 10);

    // Assert
    expect(pending).toMatchObject({
      id: 5, companyCode: "globex", username: "a@globex.test", companyName: "Globex",
    });
    expect(db.calls[0].text).toContain("c.key AS company_key");
  });
});
