jest.mock("../repositories/adminUser.repository");
jest.mock("./team.service");

const adminUsers = require("../repositories/adminUser.repository");
const teamService = require("./team.service");
const AppError = require("../utils/AppError");
const { managerFor } = require("./reportsTo.service");

const ACTOR = { id: 1, roleCode: "SUPER_ADMIN" };

describe("reportsTo.managerFor", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    teamService.checkPlacement.mockResolvedValue(undefined);
  });

  it.each([
    ["EMPLOYEE", "employee"],
    ["MANAGER", "manager"],
  ])("checks the boss of a new %s", async (code, kind) => {
    // Arrange
    adminUsers.roleCodeOf.mockResolvedValue(code);

    // Act
    const managerId = await managerFor({
      actor: ACTOR, personId: null, roleId: 3, companyId: 4, managerId: "35",
    });

    // Assert
    expect(managerId).toBe(35);
    expect(teamService.checkPlacement).toHaveBeenCalledWith(4, kind, null, { managerId: 35 });
    expect(adminUsers.findById).not.toHaveBeenCalled();
  });

  it("gives a company admin no boss, whatever was sent", async () => {
    // Arrange
    adminUsers.roleCodeOf.mockResolvedValue("ADMIN");

    // Act
    const managerId = await managerFor({
      actor: ACTOR, personId: 7, roleId: 2, companyId: 4, managerId: 35,
    });

    // Assert
    expect(managerId).toBeNull();
    expect(teamService.checkPlacement).not.toHaveBeenCalled();
  });

  it("uses the person's current role and company when the edit leaves them out", async () => {
    // Arrange
    adminUsers.findById.mockResolvedValue({ RoleId: 4, CompanyId: 9 });
    adminUsers.roleCodeOf.mockResolvedValue("MANAGER");

    // Act
    await managerFor({
      actor: ACTOR, personId: 7, roleId: null, companyId: null, managerId: "",
    });

    // Assert
    expect(adminUsers.findById).toHaveBeenCalledWith("user", ACTOR, 7);
    expect(adminUsers.roleCodeOf).toHaveBeenCalledWith(4);
    expect(teamService.checkPlacement).toHaveBeenCalledWith(9, "manager", 7, { managerId: null });
  });

  it("passes on a boss who does not fit", async () => {
    // Arrange
    adminUsers.roleCodeOf.mockResolvedValue("EMPLOYEE");
    teamService.checkPlacement.mockRejectedValue(new AppError(400, "VALIDATION_FAILED", "No."));

    // Act / Assert
    await expect(managerFor({
      actor: ACTOR, personId: null, roleId: 3, companyId: 4, managerId: 10,
    })).rejects.toThrow("No.");
  });
});
