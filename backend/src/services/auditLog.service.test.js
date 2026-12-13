jest.mock("../repositories/auditLog.repository");
jest.mock("./audit.service");

const auditLogRepository = require("../repositories/auditLog.repository");
const auditService = require("./audit.service");
const service = require("./auditLog.service");
const { AUDIT_EVENTS } = require("../constants/auditEvents");
const { categoryOf } = require("../constants/auditCategories");

const ROW = {
  id: "41",
  performedAt: new Date("2026-12-14T04:42:00Z"),
  eventType: "COMPANY_MODULES_CHANGED",
  entityType: "CompanyModules",
  entityId: "2",
  companyId: 2,
  companyName: "Globex",
  actorId: 1,
  actorName: "Super Admin",
  actorRole: "SUPER_ADMIN",
  targetName: null,
  oldValue: { REPORTS: true },
  newValue: { REPORTS: false },
  ipAddress: "49.36.1.2",
  userAgent: "jest",
  total: 31,
};

beforeEach(() => jest.resetAllMocks());

describe("audit categories", () => {
  it.each([
    ["AUTH_LOGIN_FAILED", "SECURITY"],
    ["USER_PASSWORD_RESET", "SECURITY"],
    ["USER_INVITED", "PEOPLE"],
    ["COMPANY_PLAN_CHANGED", "PLATFORM"],
    ["AUDIT_LOG_EXPORTED", "PLATFORM"],
    ["ACCOUNTS_TRANSFERRED", "CLIENTS"],
    ["ACTIVITY_TYPE_CREATED", "SETTINGS"],
    ["ACTIVITY_STATUS_CHANGED", "VISITS"],
    ["DESIGNATIONS_REORDERED", "SETTINGS"],
  ])("puts %s under %s", (event, category) => {
    // Act / Assert
    expect(categoryOf(event)).toBe(category);
  });

  it("lists every known event under exactly one category", () => {
    // Act
    const listed = service.eventChoices().flatMap((c) => c.events);

    // Assert
    expect(listed.sort()).toEqual(Object.values(AUDIT_EVENTS).sort());
  });
});

describe("auditLog.filtersOf", () => {
  it("turns a category into its events and escapes wildcards in the search", () => {
    // Act
    const filters = service.filtersOf({ category: "PLATFORM", search: " 50%_off " });

    // Assert
    expect(filters.eventTypes).toContain("COMPANY_CREATED");
    expect(filters.eventTypes).not.toContain("AUTH_LOGIN_FAILED");
    expect(filters.search).toBe("50%_off");
    expect(filters.like).toBe("%50\\%\\_off%");
  });

  it("prefers one event over its category, and leaves empty filters out", () => {
    // Act / Assert
    expect(service.filtersOf({ category: "SECURITY", eventType: "AUTH_LOGOUT" }).eventTypes)
      .toEqual(["AUTH_LOGOUT"]);
    expect(service.filtersOf({ search: "  " })).toEqual({
      companyId: null, eventTypes: null, from: null, to: null, search: null, like: null,
    });
  });
});

describe("auditLog.list", () => {
  it("returns 15 entries a page with the total", async () => {
    // Arrange
    auditLogRepository.search.mockResolvedValue([ROW]);

    // Act
    const page = await service.list({ page: 3, companyId: 2 });

    // Assert
    expect(auditLogRepository.search)
      .toHaveBeenCalledWith(expect.objectContaining({ companyId: 2 }), { limit: 15, offset: 30 });
    expect(page).toMatchObject({ total: 31, page: 3, pageSize: 15 });
    expect(page.items[0]).toEqual({
      id: 41,
      performedAt: ROW.performedAt,
      eventType: "COMPANY_MODULES_CHANGED",
      category: "PLATFORM",
      entityType: "CompanyModules",
      entityId: "2",
      targetName: null,
      company: { id: 2, name: "Globex" },
      actor: { id: 1, name: "Super Admin", role: "SUPER_ADMIN" },
      oldValue: { REPORTS: true },
      newValue: { REPORTS: false },
      ipAddress: "49.36.1.2",
      userAgent: "jest",
    });
  });

  it("names who did it when nobody was signed in", async () => {
    // Arrange
    auditLogRepository.search.mockResolvedValue([
      {
        ...ROW, actorId: null, eventType: "AUTH_LOGIN_FAILED", companyId: null,
      },
      { ...ROW, actorId: null, eventType: "MISSED_VISITS_MARKED" },
    ]);

    // Act
    const { items } = await service.list({});

    // Assert
    expect(items.map((i) => i.actor.name)).toEqual(["Not signed in", "System"]);
    expect(items[0].company).toBeNull();
  });

  it("answers an empty page with a zero total", async () => {
    // Arrange
    auditLogRepository.search.mockResolvedValue([]);

    // Act / Assert
    expect(await service.list({})).toEqual({
      items: [], total: 0, page: 1, pageSize: 15,
    });
  });
});

describe("auditLog.exportCsv", () => {
  const CTX = { userId: 1, ip: "10.0.0.1", userAgent: "jest" };

  it("writes a header and one quoted line per entry, and logs the export", async () => {
    // Arrange
    auditLogRepository.search.mockResolvedValue([ROW]);

    // Act
    const { csv, rows } = await service.exportCsv(CTX, { companyId: 2 });

    // Assert
    expect(rows).toBe(1);
    const lines = csv.replace(/^\uFEFF/, "").trim().split("\r\n");
    expect(lines[0]).toBe('"When (UTC)","Who","Role","Company","Event","Record","Record id",'
      + '"Before","After","IP address"');
    expect(lines[1]).toBe('"2026-12-14T04:42:00.000Z","Super Admin","SUPER_ADMIN","Globex",'
      + '"COMPANY_MODULES_CHANGED","CompanyModules","2","{""REPORTS"":true}",'
      + '"{""REPORTS"":false}","49.36.1.2"');
    expect(auditLogRepository.search).toHaveBeenCalledWith(expect.anything(), {
      limit: 10000, offset: 0,
    });
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "AUDIT_LOG_EXPORTED",
      companyId: 2,
      newValue: { rows: 1, filters: { companyId: 2 } },
    }));
  });

  it("keeps text that looks like a formula as plain text", async () => {
    // Arrange
    auditLogRepository.search.mockResolvedValue([{ ...ROW, actorName: "=HYPERLINK(1)" }]);

    // Act
    const { csv } = await service.exportCsv(CTX, {});

    // Assert
    expect(csv).toContain("\"'=HYPERLINK(1)\"");
  });
});
