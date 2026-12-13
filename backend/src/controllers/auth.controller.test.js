jest.mock("../services/auth.service");

const authService = require("../services/auth.service");
const AppError = require("../utils/AppError");
const authController = require("./auth.controller");
const inviteService = require("../services/invite.service");
const passwordChangeService = require("../services/passwordChange.service");
const viewAsService = require("../services/viewAs.service");

const { logout, refresh } = authController;
const { mockResponse } = require("../../test/helpers/mockResponse");

function bareRequest() {
  return { ip: "127.0.0.1", get: () => undefined };
}

describe("auth.controller without cookie-parser", () => {
  it("passes an undefined refresh token to logout and still clears cookies", async () => {
    // Arrange
    const res = mockResponse();
    authService.logout.mockResolvedValue(undefined);

    // Act
    await logout(bareRequest(), res);

    // Assert
    expect(authService.logout).toHaveBeenCalledWith({
      refreshToken: undefined, ip: "127.0.0.1", userAgent: "",
    });
    expect(res.clearCookie).toHaveBeenCalledTimes(4);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it("clears cookies and rethrows when the session is rejected", async () => {
    // Arrange
    const res = mockResponse();
    const error = new AppError(401, "AUTH_REFRESH_INVALID", "Session is no longer valid.");
    authService.refresh.mockRejectedValue(error);

    // Act
    const result = refresh(bareRequest(), res);

    // Assert
    await expect(result).rejects.toBe(error);
    expect(res.clearCookie).toHaveBeenCalledTimes(4);
  });

  it("keeps cookies and rethrows when refresh fails for a transient reason", async () => {
    // Arrange
    const res = mockResponse();
    const error = new Error("db down");
    authService.refresh.mockRejectedValue(error);

    // Act
    const result = refresh(bareRequest(), res);

    // Assert
    await expect(result).rejects.toBe(error);
    expect(res.clearCookie).not.toHaveBeenCalled();
  });

  it("does not set cookies when another tab already rotated the token", async () => {
    // Arrange
    const res = mockResponse();
    authService.refresh.mockResolvedValue({ user: { id: 1 }, rotatedConcurrently: true });

    // Act
    await refresh(bareRequest(), res);

    // Assert
    expect(res.cookie).not.toHaveBeenCalled();
    expect(res.json.mock.calls[0][0].data).toEqual({ user: { id: 1 } });
  });
});

describe("auth.controller invites, password change and view-as", () => {
  const SESSION = {
    user: { id: 4 }, accessToken: "at", refreshToken: "rt", isPersistent: false,
  };
  const request = (extra) => ({
    ip: "127.0.0.1", get: () => "", cookies: {}, ...extra,
  });

  afterEach(() => jest.restoreAllMocks());

  it("signs in someone who accepted an invite", async () => {
    // Arrange
    jest.spyOn(inviteService, "accept").mockResolvedValue(SESSION);
    const res = mockResponse();

    // Act
    await authController.acceptInvite(request({ body: { token: "t", newPassword: "p" } }), res);

    // Assert
    expect(res.cookie).toHaveBeenCalledWith("wk_at", "at", expect.anything());
    expect(res.json.mock.calls[0][0].data).toEqual({ user: { id: 4 } });
  });

  it("renews the session after a password change", async () => {
    // Arrange
    const change = jest.spyOn(passwordChangeService, "changePassword").mockResolvedValue(SESSION);
    const res = mockResponse();

    // Act
    await authController.changePassword(request({
      user: { id: 4 }, body: { currentPassword: "a", newPassword: "b" },
    }), res);

    // Assert
    expect(change).toHaveBeenCalledWith(expect.objectContaining({ userId: 4, newPassword: "b" }));
    expect(res.json.mock.calls[0][0].message).toBe("Password changed.");
  });

  it("ends a view and clears its cookie", async () => {
    // Arrange
    const end = jest.spyOn(viewAsService, "end").mockResolvedValue(true);
    const res = mockResponse();

    // Act
    await authController.exitViewAs(request({ user: { id: 10, viewAs: { actorId: 1 } } }), res);

    // Assert
    expect(end)
      .toHaveBeenCalledWith(expect.objectContaining({ id: 10 }), "exit", expect.anything());
    expect(res.clearCookie).toHaveBeenCalledWith("wk_va", expect.anything());
  });
});
