jest.mock("../repositories/workDay.repository");
jest.mock("./dayContext", () => ({
  ...jest.requireActual("./dayContext"), dayContext: jest.fn(),
}));

const workDayRepository = require("../repositories/workDay.repository");
const { dayContext } = require("./dayContext");
const {
  peopleScope, othersSql, reaches, accessTo, viewableDay,
} = require("./dayAccess");
const { USERS } = require("../../test/helpers/apiHarness");
const { dayRow, dayCtx } = require("../../test/helpers/workDayFixtures");

const OWN_MANAGER = {
  ...USERS.manager,
  access: { DAILY_REPORTS: { actions: ["VIEW"], scope: "OWN" } },
};
const COMPANY_MANAGER = {
  ...USERS.manager,
  access: { DAILY_REPORTS: { actions: ["VIEW", "APPROVE"], scope: "COMPANY" } },
};

beforeEach(() => {
  dayContext.mockResolvedValue(dayCtx());
  workDayRepository.inTeam.mockResolvedValue(true);
  workDayRepository.findById.mockResolvedValue(dayRow());
});

describe("dayAccess scopes", () => {
  it("gives each role its reach and SQL", () => {
    // Arrange
    const params = {};

    // Act
    const employee = peopleScope(USERS.employee, 2);
    const manager = peopleScope(USERS.manager, 2);
    const admin = peopleScope(USERS.admin, 2, "ATTENDANCE");

    // Assert
    expect(employee).toEqual({
      companyId: 2, viewerId: 30, teamManagerId: null, ownUserId: 30,
    });
    expect(manager).toMatchObject({ teamManagerId: 20, ownUserId: null });
    expect(admin).toMatchObject({ teamManagerId: null, ownUserId: null });
    expect(othersSql(employee, "w.user_id", params)).toBe("w.user_id = @scopeOwnId");
    expect(othersSql(manager, "u.id", params)).toBe(
      "u.id IN (SELECT user_id FROM user_team(@teamCompanyId::int, @teamManagerId::int))",
    );
    expect(othersSql(admin, "u.id", params)).toBe("u.id <> @scopeViewerId");
    expect(params).toEqual({
      scopeOwnId: 30, teamManagerId: 20, teamCompanyId: 2, scopeViewerId: 10,
    });
  });

  it("reaches team members, the company, never oneself", async () => {
    // Act / Assert
    expect(await reaches(USERS.manager, 2, 30)).toBe(true);
    expect(workDayRepository.inTeam).toHaveBeenCalledWith(2, 20, 30);
    expect(await reaches(USERS.manager, 2, 20)).toBe(false);
    expect(await reaches(USERS.admin, 2, 30)).toBe(true);
    expect(await reaches(OWN_MANAGER, 2, 30)).toBe(false);
  });

  it("gives view and review access", async () => {
    // Arrange
    workDayRepository.inTeam.mockResolvedValueOnce(false);

    // Act / Assert
    expect(await accessTo(USERS.employee, 2, 30)).toEqual({ canView: true, mayReview: false });
    expect(await accessTo(USERS.manager, 2, 31)).toEqual({ canView: false, mayReview: false });
    expect(await accessTo(USERS.manager, 2, 30)).toEqual({ canView: true, mayReview: true });
    expect(await accessTo(COMPANY_MANAGER, 2, 30)).toEqual({ canView: true, mayReview: true });
  });
});

describe("dayAccess days", () => {
  it("needs the Super Admin to name the company and pins everyone else to their own", async () => {
    // Act
    const named = await viewableDay(USERS.superAdmin, 5, 3);
    const none = viewableDay(USERS.superAdmin, 5);
    const other = viewableDay(USERS.employee, 5, 9);

    // Assert
    expect(dayContext).toHaveBeenCalledWith(3);
    expect(named.access).toEqual({ canView: true, mayReview: true });
    await expect(none).rejects.toMatchObject({ status: 400, errorCode: "COMPANY_REQUIRED" });
    await expect(other).rejects.toMatchObject({ status: 403 });
  });

  it("returns a day the viewer may see and 404 otherwise", async () => {
    // Act
    const own = await viewableDay(USERS.employee, 5);
    workDayRepository.findById.mockResolvedValueOnce(null);
    const missing = viewableDay(USERS.employee, 6);
    await expect(missing).rejects.toMatchObject({ status: 404 });
    workDayRepository.findById.mockResolvedValueOnce(dayRow({ user_id: 31 }));
    const other = viewableDay(USERS.employee, 7);

    // Assert
    expect(own).toMatchObject({ row: { id: 5 }, access: { canView: true, mayReview: false } });
    expect(own.ctx.companyId).toBe(2);
    await expect(other).rejects.toThrow("Daily report not found.");
  });
});
