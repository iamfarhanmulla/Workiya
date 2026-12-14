const request = require("supertest");

jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../services/system.service");
jest.mock("../services/announcement.service");
jest.mock("../services/authSessions.service");

const app = require("../app");
const systemService = require("../services/system.service");
const announcementService = require("../services/announcement.service");
const authSessions = require("../services/authSessions.service");
const { XHR, USERS, authCookie } = require("../../test/helpers/apiHarness");

function send(method, url, user = USERS.superAdmin, body = undefined) {
  const req = request(app)[method](`/api/v1${url}`).set("Cookie", authCookie(user)).set(XHR);
  return body === undefined ? req : req.send(body);
}

const ANNOUNCEMENT = { title: "Maintenance", body: "Sunday 2-3 am", level: "WARNING" };

beforeEach(() => jest.clearAllMocks());

describe("system routes", () => {
  it.each([
    ["/system/health", "health", { api: { state: "OK" } }],
    ["/system/failed-emails", "failedEmails", [{ id: 1 }]],
    ["/system/security", "security", { lockedAccounts: [] }],
  ])("gives the Super Admin %s", async (url, fn, data) => {
    // Arrange
    systemService[fn].mockResolvedValue(data);

    // Act
    const res = await send("get", url);

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(data);
  });

  it("unlocks an account", async () => {
    // Act
    const res = await send("post", "/system/users/4/unlock");

    // Assert
    expect(res.status).toBe(200);
    expect(systemService.unlock).toHaveBeenCalledWith(expect.objectContaining({ userId: 1 }), 4);
  });

  it.each([USERS.admin, USERS.manager])("is WorKiya only", async (user) => {
    // Act
    const res = await send("get", "/system/health", user);

    // Assert
    expect(res.status).toBe(403);
  });
});

describe("announcement routes", () => {
  it("lists, adds, edits and deletes announcements for the Super Admin", async () => {
    // Arrange
    announcementService.list.mockResolvedValue([{ id: 5 }]);
    announcementService.create.mockResolvedValue({ id: 5 });
    announcementService.update.mockResolvedValue({ id: 5 });

    // Act
    const listed = await send("get", "/system/announcements");
    const added = await send("post", "/system/announcements", USERS.superAdmin, ANNOUNCEMENT);
    const edited = await send("put", "/system/announcements/5", USERS.superAdmin, {
      ...ANNOUNCEMENT, isActive: false,
    });
    const deleted = await send("delete", "/system/announcements/5");

    // Assert
    expect([listed.status, added.status, edited.status, deleted.status])
      .toEqual([200, 201, 200, 200]);
    expect(announcementService.update)
      .toHaveBeenCalledWith(expect.anything(), 5, expect.objectContaining({ isActive: false }));
    expect(announcementService.remove).toHaveBeenCalledWith(expect.anything(), 5);
  });

  it.each([
    [{ ...ANNOUNCEMENT, title: "" }],
    [{ ...ANNOUNCEMENT, level: "LOUD" }],
    [{ ...ANNOUNCEMENT, roleCodes: ["SUPER_ADMIN"] }],
    [{ ...ANNOUNCEMENT, startsAt: "2026-12-20", endsAt: "2026-12-19" }],
  ])("refuses a bad announcement %p", async (body) => {
    // Act
    const res = await send("post", "/system/announcements", USERS.superAdmin, body);

    // Assert
    expect(res.status).toBe(400);
    expect(announcementService.create).not.toHaveBeenCalled();
  });

  it("shows anyone signed in their announcements and lets them close one", async () => {
    // Arrange
    announcementService.currentFor.mockResolvedValue([{ id: 5, title: "Maintenance" }]);

    // Act
    const current = await send("get", "/announcements", USERS.employee);
    const closed = await send("post", "/announcements/5/dismiss", USERS.employee);

    // Assert
    expect(current.body.data).toEqual([{ id: 5, title: "Maintenance" }]);
    expect(closed.status).toBe(200);
    expect(announcementService.dismiss)
      .toHaveBeenCalledWith(expect.objectContaining({ id: 30 }), 5);
  });
});

describe("own session routes", () => {
  it("lists this person's sessions with the refresh cookie and ends the others", async () => {
    // Arrange
    authSessions.list.mockResolvedValue([{ id: 3, current: true }]);
    authSessions.revokeOthers.mockResolvedValue(2);
    const cookies = `${authCookie(USERS.superAdmin)}; wk_rt=rt-cookie`;

    // Act
    const listed = await request(app).get("/api/v1/auth/sessions").set(XHR).set("Cookie", cookies);
    const ended = await request(app).post("/api/v1/auth/sessions/revoke-others").set(XHR)
      .set("Cookie", cookies);
    authSessions.revokeOthers.mockResolvedValue(1);
    const one = await request(app).post("/api/v1/auth/sessions/revoke-others").set(XHR)
      .set("Cookie", cookies);

    // Assert
    expect(listed.body.data).toEqual([{ id: 3, current: true }]);
    expect(authSessions.list).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }), "rt-cookie");
    expect(ended.body).toMatchObject({ data: { ended: 2 }, message: "2 other sessions ended." });
    expect(one.body.message).toBe("1 other session ended.");
  });
});
