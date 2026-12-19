/* eslint-disable @stylistic/max-len -- readable one-line expectations */
jest.mock("../repositories/workDay.repository");

const workDayRepository = require("../repositories/workDay.repository");
const access = require("./clientChangeAccess");
const { DEFAULT_CLIENT_CHANGE_RULES: RULES } = require("../constants/clientChanges");
const { USERS } = require("../../test/helpers/apiHarness");

const ADMINS = { ...RULES, approver: "ADMINS" };
const companyScoped = {
  ...USERS.manager,
  access: { CLIENT_CHANGES: { actions: ["VIEW", "ADD", "APPROVE"], scope: "COMPANY" } },
};

describe("clientChangeAccess.assertCanAsk", () => {
  it("lets people ask while the rules allow it", () => {
    // Act / Assert
    expect(() => access.assertCanAsk(USERS.employee, RULES, "NEW")).not.toThrow();
  });

  it("refuses when switched off, except for admins", () => {
    // Act
    const off = (() => {
      try {
        return access.assertCanAsk(USERS.employee, { ...RULES, enabled: false }, "NEW");
      } catch (e) {
        return e;
      }
    })();

    // Assert
    expect(off).toMatchObject({ status: 403, errorCode: "CLIENT_CHANGES_OFF" });
    expect(() => access.assertCanAsk(USERS.admin, { ...RULES, enabled: false }, "EDIT"))
      .not.toThrow();
  });

  it.each([["NEW", "allowAdd"], ["EDIT", "allowEdit"], ["REMOVE", "allowRemove"]])(
    "refuses %s when %s is off",
    (type, flag) => {
      // Act / Assert
      expect(() => access.assertCanAsk(USERS.admin, { ...RULES, [flag]: false }, type))
        .toThrow(/switched off/);
    },
  );
});

describe("clientChangeAccess.needsApproval", () => {
  it("applies only to managers while the rule and the feature are on", () => {
    // Arrange
    const strict = { ...RULES, managerChangesNeedApproval: true };

    // Act / Assert
    expect(access.needsApproval(USERS.manager, strict)).toBe(true);
    expect(access.needsApproval(USERS.manager, RULES)).toBe(false);
    expect(access.needsApproval(USERS.manager, { ...strict, enabled: false })).toBe(false);
    expect(access.needsApproval(USERS.admin, strict)).toBe(false);
  });
});

describe("clientChangeAccess.queueScope and mayDecide", () => {
  it("gives admins everyone else, managers their team, employees nobody", () => {
    // Act / Assert
    expect(access.queueScope(USERS.admin, RULES)).toEqual({ exceptUserId: 10 });
    expect(access.queueScope(USERS.manager, RULES)).toEqual({ teamManagerId: 20, exceptUserId: 20 });
    expect(access.queueScope(companyScoped, RULES)).toEqual({ exceptUserId: 20 });
    expect(access.queueScope(USERS.employee, RULES)).toBeNull();
    expect(access.queueScope(USERS.manager, ADMINS)).toBeNull();
  });

  it("decides team requests, never one's own", async () => {
    // Arrange
    workDayRepository.inTeam.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    // Act
    const team = await access.mayDecide(USERS.manager, 2, 30, RULES);
    const outside = await access.mayDecide(USERS.manager, 2, 31, RULES);
    const own = await access.mayDecide(USERS.manager, 2, 20, RULES);
    const admin = await access.mayDecide(USERS.admin, 2, 30, ADMINS);
    const employee = await access.mayDecide(USERS.employee, 2, 31, RULES);

    // Assert
    expect([team, outside, own, admin, employee]).toEqual([true, false, false, true, false]);
    expect(workDayRepository.inTeam).toHaveBeenCalledWith(2, 20, 30);
  });
});
