const { compileNamed } = require("../src/config/namedParams");
const { INDUSTRY_TEMPLATES } = require("../src/constants/industryTemplates");
const seed = require("./seed-demo-data");
const legacy = require("./seed-demo-reports");

const ENV = Object.freeze({ DATABASE_URL_DIRECT: "postgres://demo.invalid/db" });
const PASSWORD = "Demo#Passw0rd!";

function companyRow(id, overrides = {}) {
  return {
    id,
    name: `Company ${id}`,
    key: `co-${id}`,
    time_zone: "Asia/Kolkata",
    industry: "PHARMA",
    feature_territory: true,
    feature_categories: true,
    today: "2026-12-17",
    now_minutes: 760,
    demo_users: 3,
    demo_clients: 8,
    ...overrides,
  };
}

// Lookup rows for a company set up with the given industry template.
function lookupsOf(industry) {
  const t = INDUSTRY_TEMPLATES[industry];
  return {
    designations: t.designations.map(([name], i) => ({ id: 100 + i, name })),
    types: t.clientTypes.map((type, i) => ({ id: 200 + i, code: type.code })),
    categories: t.clientTypes.flatMap((type, i) => type.categories
      .map(([name], j) => ({ id: 300 + i * 10 + j, client_type_id: 200 + i, name }))),
  };
}

// A fake of src/config/db that answers by the SQL it is given and records every call.
function fakeDb({
  companies = { 1: companyRow(1) }, industry = "PHARMA", categories = true, areas = [],
} = {}) {
  const calls = [];
  let nextId = 1000;
  const lookups = lookupsOf(industry);
  if (!categories) lookups.categories = [];
  const newId = () => {
    nextId += 1;
    return nextId;
  };
  const answers = [
    [/FROM companies c/, (p) => (companies[p.companyId] ? [companies[p.companyId]] : [])],
    [/lower\(username\) AS username/, () => [{ username: "demo.someone", email: null }]],
    [/SELECT id, code FROM roles/, () => [{ id: 2, code: "MANAGER" }, { id: 3, code: "EMPLOYEE" }]],
    [/FROM designations/, () => lookups.designations],
    [/FROM client_types/, () => lookups.types],
    [/FROM client_categories/, () => lookups.categories],
    [/SELECT id FROM activity_types/, () => [{ id: 7 }]],
    [/SELECT id, branch_id FROM areas/, () => areas],
    [/INSERT INTO (users|branches|activity_types)/, () => [{ id: newId() }]],
    [/nextval/, (p) => Array.from({ length: p.count }, () => ({ id: newId() }))],
    [/INSERT INTO areas/, (p) => JSON.parse(p.rows).map((r) => ({ ...r, id: newId() }))],
  ];
  const query = async (text, params = {}) => {
    calls.push({ text, params });
    compileNamed(text, params);
    const match = answers.find(([pattern]) => pattern.test(text));
    const found = match ? match[1](params) : [];
    return { rows: found, rowCount: found.length };
  };
  return {
    calls,
    query: jest.fn(query),
    withTransaction: jest.fn(async (work) => {
      calls.push({ text: "BEGIN" });
      const result = await work({ query });
      calls.push({ text: "COMMIT" });
      return result;
    }),
    configure: jest.fn(async () => {}),
    closePool: jest.fn(async () => {}),
  };
}

function deps(overrides = {}) {
  const output = [];
  return {
    output,
    env: ENV,
    out: (text) => output.push(text),
    db: fakeDb(),
    setup: { applyIndustry: jest.fn(async () => ({})) },
    passwords: {
      isAcceptablePassword: (p) => p.length >= 8,
      hashPassword: jest.fn(async () => ({
        passwordHash: "$argon2id$hash", passwordSalt: "", passwordIterations: 0,
      })),
    },
    ...overrides,
  };
}

const run = (args, d) => seed.main(["node", "seed", ...args], d);
const texts = (d) => d.db.calls.map((c) => c.text);
const rowsOf = (d, pattern) => JSON.parse(d.db.calls.find((c) => pattern.test(c.text)).params.rows);

describe("seed-demo-data options", () => {
  it("reads companies, industries, --yes, --remove and --url-env", () => {
    // Act
    const options = seed.parseArgs(["node", "s", "--companies", "1, 2,2", "--industry",
      "1=pharma,2=FIELD_SERVICE", "--yes", "--url-env", "DATABASE_URL_TEST"]);

    // Assert
    expect(options).toEqual({
      confirmed: true,
      remove: false,
      urlEnv: "DATABASE_URL_TEST",
      companyIds: [1, 2],
      industries: new Map([[1, "PHARMA"], [2, "FIELD_SERVICE"]]),
    });
    expect(seed.problemWith(options)).toBeNull();
  });

  it.each([
    ["no companies", []],
    ["a bad company id", ["--companies", "1,x"]],
    ["an unknown industry", ["--companies", "1", "--industry", "1=SPACE"]],
    ["an industry for an unlisted company", ["--companies", "1", "--industry", "3=PHARMA"]],
    ["--industry with --remove", ["--companies", "1", "--remove", "--industry", "1=PHARMA"]],
  ])("refuses %s with the usage text", async (_label, args) => {
    // Arrange
    const d = deps();

    // Act
    const code = await run(args, d);

    // Assert
    expect(code).toBe(1);
    expect(d.output.join("")).toContain("Usage:");
    expect(d.db.configure).not.toHaveBeenCalled();
  });

  it("refuses a too short DEMO_USER_PASSWORD without printing it", async () => {
    // Arrange
    const d = deps({ env: { ...ENV, DEMO_USER_PASSWORD: "short" } });

    // Act
    const code = await run(["--companies", "1"], d);

    // Assert
    expect(code).toBe(1);
    expect(d.output.join("")).not.toContain("short\n");
    expect(d.output.join("")).toContain("8 to 256");
  });

  it("fails when the target database variable is not set", async () => {
    // Act
    const result = run(["--companies", "1"], deps({ env: {} }));

    // Assert
    await expect(result).rejects.toThrow("DATABASE_URL_DIRECT is not set.");
  });
});

describe("seed-demo-data dry run", () => {
  it("prints the planned counts and writes nothing", async () => {
    // Arrange
    const d = deps();

    // Act
    const code = await run(["--companies", "1,9", "--industry", "1=FIELD_SERVICE"], d);

    // Assert
    const output = d.output.join("");
    expect(code).toBe(0);
    expect(output).toContain("Target: DATABASE_URL_DIRECT");
    expect(output).toContain("industry PHARMA -> FIELD_SERVICE: would replace 3 demo people");
    expect(output).toMatch(/clients \d+ \((CUSTOMER|SITE)/);
    expect(output).toContain("Company 9: not found, skipped.");
    expect(output).toContain("Dry run only.");
    expect(d.db.withTransaction).not.toHaveBeenCalled();
    expect(d.setup.applyIndustry).not.toHaveBeenCalled();
    expect(d.passwords.hashPassword).not.toHaveBeenCalled();
    expect(texts(d).some((t) => /INSERT|DELETE|UPDATE/.test(t))).toBe(false);
    expect(d.db.closePool).toHaveBeenCalled();
  });
});

describe("seed-demo-data --yes", () => {
  it("writes each company in one transaction, removing old demo data first", async () => {
    // Arrange
    const d = deps({ db: fakeDb({ companies: { 1: companyRow(1), 2: companyRow(2) } }) });

    // Act
    const code = await run(["--companies", "1,2", "--yes"], d);

    // Assert
    expect(code).toBe(0);
    expect(d.db.withTransaction).toHaveBeenCalledTimes(2);
    const all = texts(d);
    const begin = all.indexOf("BEGIN");
    expect(all[begin + 1]).toMatch(/SELECT id FROM users\s+WHERE company_id = @companyId/);
    expect(all[all.indexOf("COMMIT") - 1]).toMatch(/INSERT INTO audit_logs/);
    expect(d.output.join("")).toContain("company code: co-1");
  });

  it("tags demo rows and uses the company's own type and category ids", async () => {
    // Arrange
    const d = deps();

    // Act
    await run(["--companies", "1", "--yes"], d);

    // Assert
    const users = d.db.calls.filter((c) => /INSERT INTO users/.test(c.text));
    users.forEach((c) => expect(c.params.mark).toBe("DEMO_DATA"));
    expect(users.some((c) => c.params.username === "demo.someone")).toBe(false);
    const accounts = d.db.calls.find((c) => /INSERT INTO accounts/.test(c.text));
    expect(accounts.params.mark).toBe("DEMO_DATA");
    const clients = rowsOf(d, /INSERT INTO accounts/);
    clients.forEach((c) => {
      expect(c.client_type_id).toBeGreaterThanOrEqual(200);
      expect(c.area_id).toEqual(expect.any(Number));
    });
    expect(clients.some((c) => c.category_id >= 300)).toBe(true);
    const visits = rowsOf(d, /INSERT INTO activities/);
    const reports = rowsOf(d, /INSERT INTO submissions/);
    expect(reports.length).toBeGreaterThan(0);
    expect(reports.length).toBeLessThan(visits.length);
  });

  it("gives every assignment a monthly target, from the category or its own", async () => {
    // Arrange
    const withCategories = deps();
    const without = deps({ db: fakeDb({ categories: false }) });

    // Act
    await run(["--companies", "1", "--yes"], withCategories);
    await run(["--companies", "1", "--yes"], without);

    // Assert
    const clients = rowsOf(withCategories, /INSERT INTO accounts/);
    rowsOf(withCategories, /INSERT INTO account_assignments/).forEach((a, i) => {
      expect(a.visits === null).toBe(clients[i].category_id !== null);
    });
    rowsOf(without, /INSERT INTO account_assignments/).forEach((a) => {
      expect(a.visits).toBeGreaterThan(0);
    });
  });

  it("creates the plan's territory when the company has no areas yet", async () => {
    // Arrange
    const d = deps();

    // Act
    await run(["--companies", "1", "--yes"], d);

    // Assert
    const all = texts(d);
    expect(all.filter((t) => /INSERT INTO branches/.test(t))).toHaveLength(2);
    expect(rowsOf(d, /INSERT INTO areas/)).toHaveLength(6);
    expect(all.some((t) => /INSERT INTO area_assignments/.test(t))).toBe(true);
  });

  it("spreads clients over the company's own areas when it has some", async () => {
    // Arrange
    const areas = [{ id: 51, branch_id: 5 }, { id: 52, branch_id: 5 }];
    const d = deps({ db: fakeDb({ areas }) });

    // Act
    await run(["--companies", "1", "--yes"], d);

    // Assert
    const all = texts(d);
    expect(all.some((t) => /INSERT INTO (branches|areas|area_assignments)/.test(t))).toBe(false);
    const used = new Set(rowsOf(d, /INSERT INTO accounts/).map((c) => c.area_id));
    expect(used).toEqual(new Set([51, 52]));
    rowsOf(d, /UPDATE users u SET branch_id/).forEach((u) => expect(u.branch_id).toBe(5));
  });

  it("adds a visit type when the company has none", async () => {
    // Arrange
    const db = fakeDb();
    const d = deps({ db });
    const plain = db.query.getMockImplementation();
    const noTypes = async (text, params) => (/SELECT id FROM activity_types/.test(text)
      ? { rows: [], rowCount: 0 } : plain(text, params));
    db.withTransaction.mockImplementation(async (work) => work({ query: noTypes }));

    // Act
    await run(["--companies", "1", "--yes"], d);

    // Assert
    const insert = db.calls.find((c) => /INSERT INTO activity_types/.test(c.text));
    expect(insert.params).toEqual({ companyId: 1, code: "DEMO_VISIT", name: "Visit" });
  });

  it("leaves territory out when the feature is off", async () => {
    // Arrange
    const company = companyRow(1, { feature_territory: false });
    const d = deps({ db: fakeDb({ companies: { 1: company } }) });

    // Act
    await run(["--companies", "1", "--yes"], d);

    // Assert
    expect(texts(d).some((t) => /INSERT INTO (branches|areas)/.test(t))).toBe(false);
    rowsOf(d, /INSERT INTO accounts/).forEach((c) => expect(c.area_id).toBeNull());
  });

  it("sets a different industry with the product's setup service first", async () => {
    // Arrange
    const d = deps({ db: fakeDb({ industry: "FIELD_SERVICE" }) });

    // Act
    await run(["--companies", "1", "--industry", "1=FIELD_SERVICE", "--yes"], d);

    // Assert
    expect(d.setup.applyIndustry).toHaveBeenCalledWith(
      expect.objectContaining({ companyId: 1, userId: null }),
      { industry: "FIELD_SERVICE" },
    );
    const codes = new Set(rowsOf(d, /INSERT INTO accounts/).map((c) => c.client_type_id));
    expect([...codes].every((id) => id === 200 || id === 201)).toBe(true);
  });

  it("does not re-apply an industry the company already has", async () => {
    // Arrange
    const d = deps();

    // Act
    await run(["--companies", "1", "--industry", "1=PHARMA", "--yes"], d);

    // Assert
    expect(d.setup.applyIndustry).not.toHaveBeenCalled();
  });

  it("hashes DEMO_USER_PASSWORD for demo people and never prints it", async () => {
    // Arrange
    const d = deps({ env: { ...ENV, DEMO_USER_PASSWORD: PASSWORD } });

    // Act
    await run(["--companies", "1", "--yes"], d);

    // Assert
    expect(d.passwords.hashPassword).toHaveBeenCalledWith(PASSWORD);
    expect(d.output.join("")).not.toContain(PASSWORD);
    expect(d.output.join("")).toContain("password in DEMO_USER_PASSWORD");
    expect(JSON.stringify(d.db.calls)).not.toContain(PASSWORD);
  });

  it("uses a random password when DEMO_USER_PASSWORD is not set", async () => {
    // Arrange
    const d = deps();

    // Act
    await run(["--companies", "1", "--yes"], d);

    // Assert
    const [[first], [second]] = d.passwords.hashPassword.mock.calls;
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(second).toMatch(/^[0-9a-f]{64}$/);
    expect(first).not.toBe(second);
    expect(d.output.join("")).toContain("random password");
  });

  it("names the company when a write fails", async () => {
    // Arrange
    const d = deps();
    d.db.withTransaction.mockRejectedValueOnce(new Error("boom"));

    // Act
    const result = run(["--companies", "1", "--yes"], d);

    // Assert
    await expect(result).rejects.toThrow("company 1: boom");
    expect(d.db.closePool).toHaveBeenCalled();
  });
});

describe("seed-demo-data --remove", () => {
  it("only reports what it would remove without --yes", async () => {
    // Arrange
    const d = deps();

    // Act
    await run(["--companies", "1", "--remove"], d);

    // Assert
    expect(d.output.join("")).toContain("would remove 3 demo people and 8 demo clients");
    expect(d.db.withTransaction).not.toHaveBeenCalled();
  });

  it("removes the demo data in one transaction and adds nothing", async () => {
    // Arrange
    const d = deps();

    // Act
    await run(["--companies", "1", "--remove", "--yes"], d);

    // Assert
    expect(d.db.withTransaction).toHaveBeenCalledTimes(1);
    const all = texts(d);
    expect(all.some((t) => /INSERT INTO (users|accounts|activities)/.test(t))).toBe(false);
    expect(all.some((t) => /DELETE FROM users/.test(t))).toBe(true);
    expect(d.output.join("")).toContain("removed 0 people");
  });

  it("keeps the old seed-demo-reports.js name working", () => {
    // Assert
    expect(legacy.main).toBe(seed.main);
  });
});
