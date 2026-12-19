const rulesRepository = require("../repositories/clientChangeRules.repository");
const { requireDirectClientEdit } = require("./requireDirectClientEdit");
const { mockResponse } = require("../../test/helpers/mockResponse");
const { USERS } = require("../../test/helpers/apiHarness");

const STRICT = {
  enabled: true,
  allow_add: true,
  allow_edit: true,
  allow_remove: true,
  approver: "MANAGER",
  manager_changes_need_approval: true,
  duplicate_check: true,
  removal_reasons: ["Closed"],
};

describe("requireDirectClientEdit", () => {
  it("sends a Manager whose changes need approval to a request", async () => {
    // Arrange
    rulesRepository.findRules.mockResolvedValueOnce(STRICT);
    const res = mockResponse();
    const next = jest.fn();

    // Act
    await requireDirectClientEdit({ user: USERS.manager }, res, next);

    // Assert
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      errorCode: "CHANGE_NEEDS_APPROVAL",
    }));
  });

  it.each([
    ["a Manager by default", USERS.manager],
    ["an admin", USERS.admin],
    ["an Employee", USERS.employee],
  ])("lets %s through", async (label, user) => {
    // Arrange
    const next = jest.fn();

    // Act
    await requireDirectClientEdit({ user }, mockResponse(), next);

    // Assert
    expect(next).toHaveBeenCalled();
  });
});
