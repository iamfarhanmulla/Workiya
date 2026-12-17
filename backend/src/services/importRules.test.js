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

  it("flags repeats and emails or usernames already used in the company, and counts what "
    + "is ready", () => {
    // Arrange
    const rows = [
      row(2),
      row(3, { email: "P2@acme.test" }),
      row(4, { email: "eve@acme.test" }),
      row(5, { email: "sam@acme.test" }),
    ];

    // Act
    const known = {
      existing: new Set(["eve@acme.test"]),
      takenUsernames: new Set(["sam@acme.test"]),
      dbManagers: new Map(),
    };
    const results = checkRows(rows, known);

    // Assert
    expect(results.map((r) => r.problem)).toEqual([
      null,
      "Same email as row 2.",
      "This email is already used in this company.",
      "This username is already used in this company.",
    ]);
    expect(summarize(results)).toEqual({
      total: 4, ready: 1, problems: 3, managers: 0, employees: 1,
    });
  });
});

describe("importRules designation, HQ and managers above managers", () => {
  const PLACES = {
    ...NONE,
    designations: new Map([
      ["asm", { id: 8, access: "MANAGER" }],
      ["tbm", { id: 9, access: "EMPLOYEE" }],
    ]),
    branches: new Map([["nashik 1", 3]]),
  };

  it.each([
    [{ designation: "tbm", hq: "NASHIK 1" }, null],
    [{ designation: "Sr. RSM" }, "Designation not found. Add it in Settings first."],
    [{ designation: "ASM" }, "ASM is a manager designation."],
    [{ designation: "TBM", role: "Manager" }, "TBM is an employee designation."],
    [{ hq: "Pune" }, "HQ not found. Add it in Territory first."],
    [{ managerEmail: "p2@acme.test" }, "Someone cannot be their own manager."],
  ])("checks the placement %o", (fields, problem) => {
    // Act
    const [result] = checkRows([row(2, fields)], PLACES);

    // Assert
    expect(result.problem).toBe(problem);
  });

  it("checks designations and HQs only when the caller passes them", () => {
    // Act
    const [result] = checkRows([row(2, { designation: "ASM", hq: "Pune" })], NONE);

    // Assert
    expect(result.problem).toBe("Designation not found. Add it in Settings first.");
  });

  it("lets a manager report to another manager row of the file", () => {
    // Arrange
    const rows = [
      row(2, { email: "asm@acme.test", role: "Manager", managerEmail: "rsm@acme.test" }),
      row(3, { email: "rsm@acme.test", role: "Manager" }),
      row(4, { managerEmail: "asm@acme.test" }),
    ];

    // Act
    const results = checkRows(rows, NONE);

    // Assert
    expect(results.map((r) => r.status)).toEqual(["ready", "ready", "ready"]);
    expect(summarize(results)).toMatchObject({ managers: 2, employees: 1 });
  });

  it("refuses an employee row as a manager, and a manager row that has a problem", () => {
    // Arrange
    const rows = [
      row(2, { email: "emp@acme.test" }),
      row(3, { managerEmail: "emp@acme.test" }),
      row(4, { email: "boss@acme.test", role: "Manager", designation: "Nope" }),
      row(5, { managerEmail: "boss@acme.test" }),
    ];

    // Act
    const results = checkRows(rows, PLACES);

    // Assert
    expect(results.map((r) => r.problem)).toEqual([
      null,
      "Manager email not found.",
      "Designation not found. Add it in Settings first.",
      "Its manager (row 4) has a problem.",
    ]);
  });

  it("passes a manager's problem down the whole chain of rows", () => {
    // Arrange: row 4 reports to row 3, row 3 to row 2, and row 2's manager is unknown.
    const rows = [
      row(2, { role: "Manager", managerEmail: "nobody@acme.test" }),
      row(3, { role: "Manager", managerEmail: "p2@acme.test" }),
      row(4, { managerEmail: "p3@acme.test" }),
    ];

    // Act
    const results = checkRows(rows, NONE);

    // Assert
    expect(results.map((r) => r.problem)).toEqual([
      "Manager email not found.",
      "Its manager (row 2) has a problem.",
      "Its manager (row 3) has a problem.",
    ]);
  });
});
