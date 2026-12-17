const { reserveHandle, emailDomain } = require("./team");
const { seededRandom, makeDice } = require("./random");
const { fieldValues, gstNumber } = require("./fieldValues");

describe("reserveHandle", () => {
  it("takes the next free number when the handle or its email is taken", () => {
    // Arrange
    const taken = {
      usernames: new Set(["demo.priya.nair"]),
      emails: new Set(["demo.priya.nair2@acme.example"]),
    };

    // Act
    const first = reserveHandle("demo.priya.nair", "acme.example", taken);
    const again = reserveHandle("demo.priya.nair", "acme.example", taken);

    // Assert
    expect(first).toEqual({
      username: "demo.priya.nair3", email: "demo.priya.nair3@acme.example",
    });
    expect(again.username).toBe("demo.priya.nair4");
    expect(taken.usernames.has("demo.priya.nair3")).toBe(true);
  });

  it("checks the email as the username for invites", () => {
    // Arrange
    const taken = { usernames: new Set(["demo.a.b@acme.example"]), emails: new Set() };

    // Act
    const invite = reserveHandle("demo.a.b", "acme.example", taken, { usernameIsEmail: true });

    // Assert
    expect(invite).toEqual({ username: "demo.a.b2@acme.example", email: "demo.a.b2@acme.example" });
  });
});

describe("emailDomain", () => {
  it("makes a reserved .example domain from the company key", () => {
    // Assert
    expect(emailDomain("King Pharma", 1)).toBe("king-pharma.example");
    expect(emailDomain("***", 7)).toBe("company-7.example");
  });
});

describe("random and field values", () => {
  it("repeats a seeded sequence and shuffles without losing items", () => {
    // Arrange
    const a = makeDice(seededRandom(5));
    const b = makeDice(seededRandom(5));

    // Act
    const shuffled = a.shuffle([1, 2, 3, 4, 5]);

    // Assert
    expect(b.shuffle([1, 2, 3, 4, 5])).toEqual(shuffled);
    expect([...shuffled].sort()).toEqual([1, 2, 3, 4, 5]);
    expect(a.weighted(["x", "y"], [0, 1])).toBe("y");
  });

  it("fills known keys and typed fields, and skips unknown free text", () => {
    // Arrange
    const dice = makeDice(seededRandom(9));
    const fields = [
      { key: "policy_no", type: "TEXT" },
      { key: "colour", type: "SELECT", options: ["Red", "Blue"] },
      { key: "visit_day", type: "DAY_MONTH" },
      { key: "remarks", type: "TEXT" },
    ];

    // Act
    const values = fieldValues(dice, fields, {
      today: "2026-12-17", lastName: "Rao", area: "Baner", city: "Pune",
    });

    // Assert
    expect(values.policy_no).toMatch(/^POL\d{8}$/);
    expect(["Red", "Blue"]).toContain(values.colour);
    expect(values.visit_day).toMatch(/^(0[1-9]|1[0-2])-(0[1-9]|1\d|2[0-8])$/);
    expect(values).not.toHaveProperty("remarks");
    expect(fieldValues(dice, [{ key: "remarks", type: "TEXT" }], {})).toBeNull();
    expect(gstNumber(dice)).toMatch(/^27[A-Z]{5}\d{4}[A-Z]1Z\d$/);
  });
});
