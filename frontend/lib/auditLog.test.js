import {
  changeRows, describe as describeEntry, eventLabel, rangeStart, toQuery, whenLabel,
} from "./auditLog";

const NOW = new Date(2026, 11, 14, 15, 30);

const entry = (overrides) => ({
  eventType: "ACCOUNT_UPDATED",
  entityType: "Account",
  entityId: "7",
  targetName: null,
  oldValue: null,
  newValue: null,
  ...overrides,
});

describe("audit log helpers", () => {
  it.each([
    ["today", new Date(2026, 11, 14, 0, 0)],
    ["7d", new Date(2026, 11, 7, 15, 30)],
    ["30d", new Date(2026, 10, 14, 15, 30)],
  ])("starts %s at the right time", (range, expected) => {
    // Act / Assert
    expect(rangeStart(range, NOW)).toBe(expected.toISOString());
  });

  it("has no start for all time", () => {
    // Act / Assert
    expect(rangeStart("all", NOW)).toBeNull();
  });

  it("turns the filters into the API query, leaving empty ones out", () => {
    // Act
    const byCategory = toQuery({
      search: " meera ", companyId: "2", event: "CATEGORY:PLATFORM", range: "all",
    }, 3);
    const byEvent = toQuery({
      search: "", companyId: "", event: "EVENT:AUTH_LOGOUT", range: "all",
    }, 1);

    // Assert
    expect(byCategory).toEqual({
      page: 3, search: "meera", companyId: "2", category: "PLATFORM",
    });
    expect(byEvent).toEqual({ page: 1, eventType: "AUTH_LOGOUT" });
  });

  it.each([
    [new Date(2026, 11, 14, 10, 12), "Today, 10:12"],
    [new Date(2026, 11, 13, 18, 40), "Yesterday, 18:40"],
    [new Date(2026, 11, 3, 9, 5), "3 Dec, 09:05"],
    [new Date(2025, 11, 3, 9, 5), "3 Dec 2025"],
  ])("shows %p as %p", (date, expected) => {
    // Act / Assert
    expect(whenLabel(date.toISOString(), NOW)).toBe(expected);
  });

  it("turns an event code into words", () => {
    // Act / Assert
    expect(eventLabel("COMPANY_PLAN_CHANGED")).toBe("Company plan changed");
  });

  it("lists every field with its value before and after", () => {
    // Act
    const rows = changeRows({ isActive: true, firstName: "Eve" }, { isActive: false });

    // Assert
    expect(rows).toEqual([
      { field: "is active", before: "on", after: "off" },
      { field: "first name", before: "Eve", after: "—" },
    ]);
  });
});

describe("audit log details line", () => {
  it.each([
    [entry({ eventType: "AUTH_LOGIN_SUCCESS" }), "Signed in"],
    [entry({ eventType: "AUTH_LOGIN_FAILED", newValue: { reason: "WRONG_PASSWORD" } }),
      "Sign-in failed · wrong password"],
    [entry({ eventType: "USER_INVITED", targetName: "Rahul", newValue: { role: "MANAGER" } }),
      "Invited Rahul as Manager"],
    [entry({ eventType: "COMPANY_CREATED", newValue: { name: "Medilife", plan: "STARTUP" } }),
      "Added Medilife · plan STARTUP"],
    [entry({
      eventType: "COMPANY_PLAN_CHANGED",
      oldValue: { plan: "STARTUP" },
      newValue: { plan: "ENTERPRISE" },
    }), "Plan STARTUP → ENTERPRISE"],
    [entry({ eventType: "MISSED_VISITS_MARKED", newValue: { count: 3 } }),
      "3 visits marked missed"],
    [entry({ eventType: "NIGHTLY_JOB_RAN", newValue: { marked: 0 } }),
      "Nightly job ran · 0 visits marked missed"],
    [entry({ eventType: "AUDIT_LOG_EXPORTED", newValue: { rows: 40 } }), "40 entries exported"],
  ])("describes %#", (item, expected) => {
    // Act / Assert
    expect(describeEntry(item)).toBe(expected);
  });

  it("lists what changed, at most three fields", () => {
    // Act
    const line = describeEntry(entry({
      eventType: "COMPANY_MODULES_CHANGED",
      oldValue: {
        REPORTS: true, EXCEL_IMPORT: false, LEAVES: false, ATTENDANCE: false, EXPENSES: true,
      },
      newValue: {
        REPORTS: false, EXCEL_IMPORT: true, LEAVES: true, ATTENDANCE: true, EXPENSES: true,
      },
    }));

    // Assert
    expect(line).toBe("reports: on → off · excel import: off → on · leaves: off → on · +1 more");
  });

  it("falls back to the record when nothing else is known", () => {
    // Act / Assert
    expect(describeEntry(entry({}))).toBe("Account #7");
    expect(describeEntry(entry({ newValue: { name: "Dr. Rao" } }))).toBe("name: Dr. Rao");
  });
});
