import { announcementState, audienceText } from "./system";

const NOW = new Date("2026-12-14T10:00:00Z");

describe("system helpers", () => {
  it.each([
    [{ isActive: false }, "Paused"],
    [{ isActive: true, startsAt: "2026-12-20T00:00:00Z" }, "Scheduled"],
    [{ isActive: true, endsAt: "2026-12-01T00:00:00Z" }, "Ended"],
    [{ isActive: true, startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-31T00:00:00Z" }, "Live"],
  ])("reads %p as %s", (a, expected) => {
    // Act / Assert
    expect(announcementState(a, NOW)).toBe(expected);
  });

  it.each([
    [{}, "Everyone"],
    [{ roleCodes: ["MANAGER"] }, "Managers in all companies"],
    [{ companyIds: [2, 9] }, "Everyone in Medilife, company 9"],
    [{ roleCodes: ["ADMIN", "EMPLOYEE"], companyIds: [2] },
      "Company Admins and Employees in Medilife"],
  ])("describes the audience of %p", (a, expected) => {
    // Act / Assert
    expect(audienceText(a, [{ Id: 2, Name: "Medilife" }])).toBe(expected);
  });
});
