const jwt = require("jsonwebtoken");
const config = require("../config/env");
const { authenticate, authenticateViewAsExit } = require("./authenticate");
const {
  signAccessToken, signViewAsToken, verifyAccessToken, verifyViewAsToken,
} = require("../services/token.service");
const { mockResponse } = require("../../test/helpers/mockResponse");

const SUPER = {
  id: 1, companyId: null, roleId: 1, roleCode: "SUPER_ADMIN",
};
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

function run(cookies, method = "GET", middleware = authenticate) {
  const req = { method, cookies };
  const res = mockResponse();
  const next = jest.fn();
  middleware(req, res, next);
  return { req, res, next };
}

const cookiesFor = (user, view = VIEW, ttl = 1800) => ({
  wk_at: signAccessToken(user), wk_va: signViewAsToken(view, ttl),
});

describe("authenticate with View as admin", () => {
  it("acts as the viewed Company Admin, remembering who is viewing", () => {
    // Act
    const { req, next } = run(cookiesFor(SUPER));

    // Assert
    expect(next).toHaveBeenCalledWith();
    expect(req.user).toMatchObject({
      id: 10, companyId: 2, roleId: 2, roleCode: "ADMIN", mustChangePassword: false,
    });
    expect(req.user.viewAs).toMatchObject({
      actorId: 1,
      actorName: "Farhan M.",
      adminName: "Meera Rao",
      companyName: "Medilife",
      reason: "Helping with the import",
    });
    expect(Date.parse(req.user.viewAs.expiresAt)).toBeGreaterThan(Date.now());
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"])("refuses every %s while viewing", (method) => {
    // Act
    const { res, next } = run(cookiesFor(SUPER), method);

    // Assert
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json.mock.calls[0][0]).toMatchObject({ errorCode: "VIEW_AS_READ_ONLY" });
  });

  it("lets the view be ended", () => {
    // Act
    const { req, next } = run(cookiesFor(SUPER), "POST", authenticateViewAsExit);

    // Assert
    expect(next).toHaveBeenCalledWith();
    expect(req.user.viewAs).toBeDefined();
  });

  it("ignores and clears a view started by another Super Admin", () => {
    // Act
    const { req, res, next } = run(cookiesFor({ ...SUPER, id: 99 }));

    // Assert
    expect(next).toHaveBeenCalled();
    expect(req.user).toMatchObject({ id: 99, roleCode: "SUPER_ADMIN" });
    expect(req.user.viewAs).toBeUndefined();
    expect(res.clearCookie).toHaveBeenCalledWith("wk_va", expect.objectContaining({ path: "/" }));
  });

  it("ignores and clears an expired or forged view", () => {
    // Arrange
    const forged = jwt.sign({ act: 1, role: "ADMIN" }, "not-the-key");

    // Act
    const expired = run(cookiesFor(SUPER, VIEW, -10));
    const fake = run({ wk_at: signAccessToken(SUPER), wk_va: forged });

    // Assert
    [expired, fake].forEach(({ req, res }) => {
      expect(req.user.roleCode).toBe("SUPER_ADMIN");
      expect(res.clearCookie).toHaveBeenCalled();
    });
  });

  it("never lets anyone but a Super Admin use a view cookie", () => {
    // Act
    const { req, res } = run(cookiesFor({
      id: 1, companyId: 5, roleId: 2, roleCode: "ADMIN",
    }));

    // Assert
    expect(req.user).toMatchObject({ companyId: 5 });
    expect(req.user.viewAs).toBeUndefined();
    expect(res.clearCookie).not.toHaveBeenCalled();
  });

  it("never mixes the two kinds of token", () => {
    // Arrange
    const viewToken = signViewAsToken(VIEW, 60);
    const accessToken = signAccessToken(SUPER);

    // Act / Assert
    expect(() => verifyAccessToken(viewToken)).toThrow();
    expect(() => verifyViewAsToken(accessToken)).toThrow();
    expect(jwt.decode(viewToken).aud).toBe(`${config.jwt.audience}:view-as`);
    expect(run({ wk_at: viewToken }).res.status).toHaveBeenCalledWith(401);
  });
});

describe("authenticate with View as admin: edges", () => {
  it("copes with a view whose names and reason are missing", () => {
    // Arrange
    const token = jwt.sign({
      act: 1, cid: 2, rid: 2, role: "ADMIN",
    }, config.jwt.privateKey, {
      algorithm: "RS256",
      subject: "10",
      issuer: config.jwt.issuer,
      audience: `${config.jwt.audience}:view-as`,
      expiresIn: 60,
    });

    // Act
    const { req } = run({ wk_at: signAccessToken(SUPER), wk_va: token });

    // Assert
    expect(req.user.viewAs).toMatchObject({
      actorName: null, adminName: null, companyName: null, reason: null,
    });
  });

  it("works without the cookie parser's cookies", () => {
    // Act
    const req = { method: "GET" };
    const res = mockResponse();
    authenticate(req, res, jest.fn());

    // Assert
    expect(res.status).toHaveBeenCalledWith(401);
  });
});
