import { canWith } from "./accessDefaults";

describe("canWith defaults for daily reports and attendance", () => {
  it.each([
    ["EMPLOYEE", "DAILY_REPORTS", "ADD", true],
    ["EMPLOYEE", "DAILY_REPORTS", "EDIT", true],
    ["EMPLOYEE", "DAILY_REPORTS", "APPROVE", false],
    ["EMPLOYEE", "ATTENDANCE", "VIEW", true],
    ["MANAGER", "DAILY_REPORTS", "APPROVE", true],
    ["MANAGER", "ATTENDANCE", "VIEW", true],
    ["ADMIN", "DAILY_REPORTS", "APPROVE", true],
  ])("%s %s %s is %s", (role, moduleKey, action, expected) => {
    // Arrange / Act / Assert
    expect(canWith(role, null, moduleKey, action)).toBe(expected);
  });

  it("follows the company's own access once it is known", () => {
    // Arrange
    const access = { DAILY_REPORTS: { actions: ["VIEW"] } };

    // Act / Assert
    expect(canWith("EMPLOYEE", access, "DAILY_REPORTS", "ADD")).toBe(false);
    expect(canWith("EMPLOYEE", access, "DAILY_REPORTS", "VIEW")).toBe(true);
  });
});
