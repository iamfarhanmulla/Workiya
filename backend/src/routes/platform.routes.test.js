const request = require("supertest");

jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../services/platformOverview.service");

const app = require("../app");
const platformOverview = require("../services/platformOverview.service");
const { XHR, USERS, authCookie } = require("../../test/helpers/apiHarness");

const get = (user) => request(app).get("/api/v1/platform/overview")
  .set("Cookie", authCookie(user)).set(XHR);

describe("platform routes", () => {
  it("gives the Super Admin the overview", async () => {
    // Arrange
    platformOverview.overview.mockResolvedValue({ totals: { users: 3 } });

    // Act
    const res = await get(USERS.superAdmin);

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ totals: { users: 3 } });
  });

  it.each([USERS.admin, USERS.manager])("refuses everyone else", async (user) => {
    // Act
    const res = await get(user);

    // Assert
    expect(res.status).toBe(403);
  });
});
