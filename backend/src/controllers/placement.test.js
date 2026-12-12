const request = require("supertest");

jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
// No change of company in these tests (the move rule has its own tests).
jest.mock("../services/companyMove.service", () => ({
  checkMove: async () => ({ moving: false }),
  managerAfterMove: async (managerId) => managerId,
}));
jest.mock("../services/team.service");

const db = require("../config/db");
const app = require("../app");
const teamService = require("../services/team.service");
const placement = require("./placement");
const AppError = require("../utils/AppError");
const { mockResponse } = require("../../test/helpers/mockResponse");
const {
  XHR, USERS, authCookie, rows,
} = require("../../test/helpers/apiHarness");

const NOT_FITTING = new AppError(400, "VALIDATION_FAILED", "Choose a valid HQ.");

beforeEach(() => {
  db.reset();
  teamService.checkPlacement.mockReset();
  teamService.saveAreas.mockReset();
});

describe("placement helpers", () => {
  it("reads ids from a person form", () => {
    // Arrange
    const body = {
      managerId: "22", designationId: "", branchId: 3, areaIds: ["4", "x", -1, 2.5, 5],
    };

    // Act
    const place = placement.placementOf(body);

    // Assert
    expect(place).toEqual({
      managerId: 22, designationId: null, branchId: 3, areaIds: [4, 5],
    });
  });

  it("leaves the areas alone when the form sends no list", () => {
    // Arrange / Act
    const place = placement.placementOf({ areaIds: "4" });

    // Assert
    expect(place.areaIds).toBeUndefined();
  });

  it("uses the request's company when there is one", async () => {
    // Arrange / Act
    const companyId = await placement.companyOfPerson("employee", USERS.admin, 2, 30);

    // Assert
    expect(companyId).toBe(2);
    expect(db.calls).toHaveLength(0);
  });

  it.each([
    [[rows({ CompanyId: 7 })], 30, 7],
    [[rows()], 30, null],
    [[], null, null],
  ])("finds the person's own company for a SUPER_ADMIN", async (responses, personId, expected) => {
    // Arrange
    db.reset(responses);

    // Act
    const companyId = await placement.companyOfPerson(
      "employee",
      USERS.superAdmin,
      null,
      personId,
    );

    // Assert
    expect(companyId).toBe(expected);
    expect(db.calls).toHaveLength(personId ? 1 : 0);
  });

  it("returns true when the placement fits", async () => {
    // Arrange
    const res = mockResponse();
    teamService.checkPlacement.mockResolvedValue(undefined);

    // Act
    const fits = await placement.checkOrReject(res, 2, "employee", 30, { branchId: 3 });

    // Assert
    expect(fits).toBe(true);
    expect(teamService.checkPlacement).toHaveBeenCalledWith(2, "employee", 30, { branchId: 3 });
    expect(res.status).not.toHaveBeenCalled();
  });

  it("sends 400 with the reason when the placement does not fit", async () => {
    // Arrange
    const res = mockResponse();
    teamService.checkPlacement.mockRejectedValue(NOT_FITTING);

    // Act
    const fits = await placement.checkOrReject(res, 2, "employee", 30, { branchId: 99 });

    // Assert
    expect(fits).toBe(false);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: false, data: null, errorCode: "VALIDATION_FAILED", message: "Choose a valid HQ.",
    }));
  });

  it.each([
    [new AppError(404, "NOT_FOUND", "Company not found.")],
    [new Error("db down")],
  ])("rethrows anything but a 400 (%p)", async (err) => {
    // Arrange
    const res = mockResponse();
    teamService.checkPlacement.mockRejectedValue(err);

    // Act
    const run = placement.checkOrReject(res, 2, "employee", 30, {});

    // Assert
    await expect(run).rejects.toBe(err);
    expect(res.status).not.toHaveBeenCalled();
  });

  it("saves areas as the signed-in user", async () => {
    // Arrange
    const req = {
      user: USERS.admin, ip: "10.0.0.1", get: jest.fn(() => "x".repeat(600)),
    };
    teamService.saveAreas.mockResolvedValue({ added: 1, removed: 0 });

    // Act
    const result = await placement.saveAreas(req, 2, 30, [4]);

    // Assert
    expect(result).toEqual({ added: 1, removed: 0 });
    expect(req.get).toHaveBeenCalledWith("user-agent");
    expect(teamService.saveAreas).toHaveBeenCalledWith({
      companyId: 2, userId: USERS.admin.id, ip: "10.0.0.1", userAgent: "x".repeat(500),
    }, 30, [4]);
  });
});

function call(method, url) {
  return request(app)[method](`/api/v1${url}`).set(XHR).set("Cookie", authCookie(USERS.admin));
}

const NEW_PERSON = {
  email: "new@globex.test", password: "Str0ng!Pass", firstName: "N", branchId: 99,
};

describe("employee and manager forms: placement checks", () => {
  it.each(["employees", "managers"])(
    "creating in /%s answers 400 with the reason and saves nothing",
    async (path) => {
      // Arrange
      db.reset([rows()]);
      teamService.checkPlacement.mockRejectedValue(NOT_FITTING);

      // Act
      const res = await call("post", `/${path}`).send(NEW_PERSON);

      // Assert
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        success: false, errorCode: "VALIDATION_FAILED", message: "Choose a valid HQ.",
      });
      expect(teamService.checkPlacement.mock.calls[0])
        .toEqual([2, path.slice(0, -1), null, expect.objectContaining({ branchId: 99 })]);
      expect(db.calls).toHaveLength(1);
      expect(teamService.saveAreas).not.toHaveBeenCalled();
    },
  );

  it.each(["employees", "managers"])(
    "updating in /%s answers 400 with the reason and saves nothing",
    async (path) => {
      // Arrange
      teamService.checkPlacement.mockRejectedValue(NOT_FITTING);

      // Act
      const res = await call("put", `/${path}/30`).send({ firstName: "N", branchId: 99 });

      // Assert
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({
        success: false, errorCode: "VALIDATION_FAILED", message: "Choose a valid HQ.",
      });
      expect(teamService.checkPlacement.mock.calls[0].slice(0, 3))
        .toEqual([2, path.slice(0, -1), "30"]);
      expect(db.calls).toHaveLength(0);
    },
  );

  it("answers 500 when the placement check itself fails", async () => {
    // Arrange
    db.reset([rows()]);
    teamService.checkPlacement.mockRejectedValue(new Error("db down"));

    // Act
    const res = await call("post", "/employees").send(NEW_PERSON);

    // Assert
    expect(res.status).toBe(500);
    expect(teamService.saveAreas).not.toHaveBeenCalled();
  });
});
