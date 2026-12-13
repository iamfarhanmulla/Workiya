const request = require("supertest");

jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../services/auditLog.service");

const app = require("../app");
const auditLogService = require("../services/auditLog.service");
const { XHR, USERS, authCookie } = require("../../test/helpers/apiHarness");

function get(url, user = USERS.superAdmin) {
  return request(app).get(`/api/v1/audit-logs${url}`).set("Cookie", authCookie(user)).set(XHR)
    .set("User-Agent", "jest-agent");
}

beforeEach(() => jest.clearAllMocks());

describe("audit log routes", () => {
  it("lists entries with the filters from the query", async () => {
    // Arrange
    auditLogService.list.mockResolvedValue({ items: [], total: 0 });

    // Act
    const res = await get("?companyId=2&category=PLATFORM&page=2&search=meera"
      + "&from=2026-12-01T00:00:00.000Z");

    // Assert
    expect(res.status).toBe(200);
    expect(auditLogService.list).toHaveBeenCalledWith({
      companyId: 2,
      category: "PLATFORM",
      page: 2,
      search: "meera",
      from: new Date("2026-12-01T00:00:00.000Z"),
    });
  });

  it.each([
    ["?category=NOPE"],
    ["?eventType=drop table"],
    ["?from=not-a-date"],
    ["?page=0"],
  ])("refuses a bad filter %s", async (query) => {
    // Act
    const res = await get(query);

    // Assert
    expect(res.status).toBe(400);
    expect(auditLogService.list).not.toHaveBeenCalled();
  });

  it.each([USERS.admin, USERS.manager, USERS.employee])("is WorKiya only", async (user) => {
    // Act
    const res = await get("", user);

    // Assert
    expect(res.status).toBe(403);
  });

  it("lists the event filter's categories", async () => {
    // Arrange
    auditLogService.eventChoices.mockReturnValue([{ key: "SECURITY", events: [] }]);

    // Act
    const res = await get("/events");

    // Assert
    expect(res.body.data).toEqual([{ key: "SECURITY", events: [] }]);
  });

  it("sends the export as a CSV download that is never cached", async () => {
    // Arrange
    auditLogService.exportCsv.mockResolvedValue({ csv: "\uFEFF\"When\"\r\n", rows: 0 });

    // Act
    const res = await get("/export?companyId=2");

    // Assert
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(res.headers["content-disposition"])
      .toMatch(/^attachment; filename="workiya-audit-log-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(auditLogService.exportCsv).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 1, userAgent: "jest-agent" }),
      { companyId: 2 },
    );
  });
});
