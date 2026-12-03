const { normalizeRow, checkRows, summarize } = require("./importRules");

const NONE = { existing: new Set(), dbManagers: new Map() };
const row = (n, fields) => normalizeRow({
  row: n, firstName: "Asha", email: `p${n}@acme.test`, role: "Employee", ...fields,
});

describe("importRules", () => {
  it("trims and lower-cases what it compares, and maps the role in any case", () => {
    // Act
    const r = normalizeRow({
      row: "4", firstName: " Asha ", email: " ASHA@Acme.Test ", role: "MANAGER", phone: 98200,
    });

    // Assert
    expect(r).toMatchObject({
      row: 4, firstName: "Asha", email: "asha@acme.test", role: "MANAGER", phone: "98200",
    });
  });

  it.each([
    [{ firstName: "" }, "First name is missing."],
    [{ email: "" }, "Email is missing."],
    [{ email: "not-an-email" }, "Email is not valid."],
    [{ email: "demo@example.com" }, "Example row from the template: delete it."],
    [{ role: "Boss" }, 'Role must be "Manager" or "Employee".'],
    [{ managerEmail: "nope" }, "Manager email is not valid."],
    [{ firstName: "x".repeat(101) }, "First name is too long (100 characters max)."],
    [{ phone: "9".repeat(31) }, "Phone is too long (30 characters max)."],
  ])("reports %o", (fields, problem) => {
    // Act
    const [result] = checkRows([row(2, fields)], NONE);

    // Assert
    expect(result).toMatchObject({ status: "problem", problem });
  });

  it("links employees to managers in the file or in WorKiya", () => {
    // Arrange
    const rows = [
      row(2, { email: "boss@acme.test", role: "Manager" }),
      row(3, { managerEmail: "boss@acme.test" }),
      row(4, { managerEmail: "old@acme.test" }),
      row(5, { email: "bad", role: "Manager" }),
      row(6, { managerEmail: "bad" }),
      row(7, { managerEmail: "ghost@acme.test" }),
    ];

    // Act
    const results = checkRows(rows, {
      existing: new Set(), dbManagers: new Map([["old@acme.test", 20]]),
    });

    // Assert
    expect(results.map((r) => r.problem)).toEqual([
      null, null, null, "Email is not valid.", "Manager email is not valid.",
      "Manager email not found.",
    ]);
  });

  it("flags repeats and people already in WorKiya, and counts what is ready", () => {
    // Arrange
    const rows = [row(2), row(3, { email: "p2@acme.test" }), row(4, { email: "eve@acme.test" })];

    // Act
    const known = { existing: new Set(["eve@acme.test"]), dbManagers: new Map() };
    const results = checkRows(rows, known);

    // Assert
    expect(results.map((r) => r.problem)).toEqual([
      null, "Same email as row 2.", "Already in WorKiya.",
    ]);
    expect(summarize(results)).toEqual({
      total: 3, ready: 1, problems: 2, managers: 0, employees: 1,
    });
  });
});
