const request = require("supertest");

jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../services/team.service");

const db = require("../config/db");
const app = require("../app");
const teamService = require("../services/team.service");
const AppError = require("../utils/AppError");
const { XHR, USERS, authCookie } = require("../../test/helpers/apiHarness");

function send(method, url, user, body) {
  const req = request(app)[method](`/api/v1/team${url}`).set("Cookie", authCookie(user)).set(XHR);
  return body === undefined ? req : req.send(body);
}

beforeEach(() => {
  db.reset();
});

describe("team routes: tree", () => {
  it.each([
    [USERS.admin, "", 2, null],
    [USERS.manager, "", 2, 20],
    [USERS.superAdmin, "?companyId=5", 5, null],
  ])("shows the tree to staff (a manager: their team)", async (user, query, companyId, team) => {
    // Arrange
    teamService.tree.mockResolvedValue([{ id: 30 }]);

    // Act
    const res = await send("get", query, user);

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([{ id: 30 }]);
    expect(teamService.tree).toHaveBeenCalledWith(companyId, team);
  });

  it("refuses an EMPLOYEE", async () => {
    // Arrange / Act
    const res = await send("get", "", USERS.employee);

    // Assert
    expect(res.status).toBe(403);
    expect(teamService.tree).not.toHaveBeenCalled();
  });
});

describe("team routes: take over", () => {
  const BODY = { fromUserId: 30, toUserId: 23 };

  it("hands work over for an ADMIN", async () => {
    // Arrange
    teamService.takeOver.mockResolvedValue({ areas: 1 });

    // Act
    const res = await send("post", "/take-over", USERS.admin, BODY);

    // Assert
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ data: { areas: 1 }, message: "Work handed over." });
    expect(teamService.takeOver).toHaveBeenCalledWith(
      expect.objectContaining({ companyId: 2, userId: USERS.admin.id }),
      BODY,
    );
  });

  it("refuses a MANAGER", async () => {
    // Arrange / Act
    const res = await send("post", "/take-over", USERS.manager, BODY);

    // Assert
    expect(res.status).toBe(403);
    expect(teamService.takeOver).not.toHaveBeenCalled();
  });

  it.each([
    [{ fromUserId: "30", toUserId: 23 }],
    [{ fromUserId: 30 }],
    [{ fromUserId: 30, toUserId: -1 }],
  ])("rejects a bad body %p", async (body) => {
    // Arrange / Act
    const res = await send("post", "/take-over", USERS.admin, body);

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.errorCode).toBe("VALIDATION_FAILED");
  });

  it("returns the service's 400 in the standard wrapper", async () => {
    // Arrange
    teamService.takeOver.mockRejectedValue(
      new AppError(400, "VALIDATION_FAILED", "Choose two different people."),
    );

    // Act
    const res = await send("post", "/take-over", USERS.admin, BODY);

    // Assert
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ success: false, message: "Choose two different people." });
  });
});
