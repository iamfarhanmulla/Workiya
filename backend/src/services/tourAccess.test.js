/* eslint-disable @stylistic/max-len -- readable one-line test names and fixtures */
jest.mock("../repositories/workDay.repository");
jest.mock("../repositories/tourPlanData.repository");

const workDayRepository = require("../repositories/workDay.repository");
const tourPlanData = require("../repositories/tourPlanData.repository");
const access = require("./tourAccess");
const { USERS } = require("../../test/helpers/apiHarness");

const withAccess = (user, scope, actions) => ({
  ...user, access: { TOUR_PROGRAMS: { actions, scope } },
});

describe("tourAccess", () => {
  it("picks the people a reviewer looks at from their scope", async () => {
    // Arrange
    tourPlanData.people.mockResolvedValue([{ id: 30 }]);

    // Act
    const team = access.reviewScope(USERS.manager);
    const company = access.reviewScope(USERS.admin);
    const own = access.reviewScope(USERS.employee);
    const people = await access.peopleInScope(USERS.manager, 2);
    const nobody = await access.peopleInScope(USERS.employee, 2);

    // Assert
    expect(team).toEqual({ teamManagerId: 20 });
    expect(company).toEqual({ exceptUserId: 10 });
    expect(own).toBeNull();
    expect(people).toEqual([{ id: 30 }]);
    expect(nobody).toEqual([]);
    expect(tourPlanData.people).toHaveBeenCalledTimes(1);
  });

  it("reaches the team below a manager, the whole company for admins, never oneself", async () => {
    // Arrange
    workDayRepository.inTeam.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    // Act / Assert
    expect(await access.reaches(USERS.manager, 2, 30)).toBe(true);
    expect(await access.reaches(USERS.manager, 2, 31)).toBe(false);
    expect(await access.reaches(USERS.admin, 2, 30)).toBe(true);
    expect(await access.reaches(USERS.admin, 2, 10)).toBe(false);
    expect(await access.reaches(USERS.employee, 2, 31)).toBe(false);
  });

  it("gives the owner view only and reviewers in scope view and review", async () => {
    // Arrange
    workDayRepository.inTeam.mockResolvedValue(true);
    const viewer = withAccess(USERS.manager, "TEAM", ["VIEW"]);
    const approver = withAccess(USERS.manager, "TEAM", ["APPROVE"]);
    const none = withAccess(USERS.manager, "TEAM", []);

    // Act / Assert
    expect(await access.accessTo(USERS.employee, 2, 30))
      .toEqual({ canView: true, mayReview: false, isOwner: true });
    expect(await access.accessTo(USERS.manager, 2, 30))
      .toEqual({ canView: true, mayReview: true, isOwner: false });
    expect(await access.accessTo(viewer, 2, 30)).toMatchObject({ canView: true, mayReview: false });
    expect(await access.accessTo(approver, 2, 30)).toMatchObject({ canView: true, mayReview: true });
    expect(await access.accessTo(none, 2, 30)).toMatchObject({ canView: false, mayReview: false });
  });
});
