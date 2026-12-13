const request = require("supertest");

jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../services/viewAs.service");
jest.mock("../services/auth.service");

const app = require("../app");
const viewAsService = require("../services/viewAs.service");
const authService = require("../services/auth.service");
const { signViewAsToken } = require("../services/token.service");
const { XHR, USERS, authCookie } = require("../../test/helpers/apiHarness");

const VIEW = {
  actorId: 1,
  actorName: "Farhan M.",
  adminId: 10,
  adminName: "Meera Rao",
  roleId: 2,
  companyId: 2,
  companyName: "Medilife",
  reason: "Helping with the import",
};
const viewing = () => `${authCookie(USERS.superAdmin)}; wk_va=${signViewAsToken(VIEW, 1800)}`;

beforeEach(() => {
  jest.clearAllMocks();
  viewAsService.end.mockResolvedValue(true);
});

describe("View as admin routes", () => {
  it("starts a view: sets the httpOnly cookie and answers who and until when", async () => {
    // Arrange
    viewAsService.start.mockResolvedValue({
      token: "tok", maxAgeMs: 1800000, view: { companyName: "Medilife", adminName: "Meera Rao" },
    });

    // Act
    const res = await request(app).post("/api/v1/companies/2/view-as").set(XHR)
      .set("Cookie", authCookie(USERS.superAdmin))
      .send({ reason: "Helping with the import" });

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Viewing Medilife as Meera Rao.");
    expect(viewAsService.start).toHaveBeenCalledWith(
      expect.objectContaining({ id: 1 }),
      2,
      "Helping with the import",
      expect.objectContaining({ ip: expect.any(String) }),
    );
    const cookie = res.headers["set-cookie"].find((c) => c.startsWith("wk_va="));
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Max-Age=1800/);
  });

  it("asks for a reason", async () => {
    // Act
    const res = await request(app).post("/api/v1/companies/2/view-as").set(XHR)
      .set("Cookie", authCookie(USERS.superAdmin))
      .send({ reason: "hi" });

    // Assert
    expect(res.status).toBe(400);
    expect(viewAsService.start).not.toHaveBeenCalled();
  });

  it("shows the app the viewed admin, with who is viewing", async () => {
    // Arrange
    authService.me.mockResolvedValue({ id: 10, roleCode: "ADMIN", firstName: "Meera" });

    // Act
    const res = await request(app).get("/api/v1/auth/me").set(XHR).set("Cookie", viewing());

    // Assert
    expect(authService.me).toHaveBeenCalledWith(10);
    expect(res.body.data.user).toMatchObject({
      id: 10,
      roleCode: "ADMIN",
      viewAs: {
        actorName: "Farhan M.", companyName: "Medilife", reason: "Helping with the import",
      },
    });
  });

  it("refuses changes while viewing, even on the admin's own pages", async () => {
    // Act
    const res = await request(app).post("/api/v1/accounts").set(XHR).set("Cookie", viewing())
      .send({ name: "Dr. Rao" });
    const password = await request(app).post("/api/v1/auth/change-password").set(XHR)
      .set("Cookie", viewing())
      .send({ currentPassword: "x", newPassword: "Str0ng!Pass#1" });

    // Assert
    expect(res.status).toBe(403);
    expect(res.body.errorCode).toBe("VIEW_AS_READ_ONLY");
    expect(password.status).toBe(403);
  });

  it("ends the view on Exit and clears the cookie", async () => {
    // Act
    const res = await request(app).post("/api/v1/auth/view-as/exit").set(XHR)
      .set("Cookie", viewing());

    // Assert
    expect(res.status).toBe(200);
    expect(viewAsService.end)
      .toHaveBeenCalledWith(expect.objectContaining({ id: 10 }), "exit", expect.anything());
    expect(res.headers["set-cookie"].some((c) => /^wk_va=;/.test(c))).toBe(true);
  });

  it("ends the view on sign-out", async () => {
    // Arrange
    authService.logout.mockResolvedValue();

    // Act
    const res = await request(app).post("/api/v1/auth/logout").set(XHR).set("Cookie", viewing());

    // Assert
    expect(res.status).toBe(200);
    expect(viewAsService.end).toHaveBeenCalledWith(
      expect.objectContaining({ id: 10, viewAs: expect.objectContaining({ actorId: 1 }) }),
      "sign-out",
      expect.anything(),
    );
  });

  it("signs out normally with a broken view cookie", async () => {
    // Arrange
    authService.logout.mockResolvedValue();

    // Act
    const res = await request(app).post("/api/v1/auth/logout").set(XHR)
      .set("Cookie", "wk_va=broken");

    // Assert
    expect(res.status).toBe(200);
    expect(viewAsService.end).not.toHaveBeenCalled();
  });
});
