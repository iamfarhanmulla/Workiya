jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/team.repository");
jest.mock("../repositories/territory.repository");
jest.mock("../repositories/designation.repository");
jest.mock("./companySetup.service");
jest.mock("./audit.service");

const db = require("../config/db");
const teamRepository = require("../repositories/team.repository");
const territoryRepository = require("../repositories/territory.repository");
const designationRepository = require("../repositories/designation.repository");
const { getFeatures } = require("./companySetup.service");
const auditService = require("./audit.service");
const service = require("./team.service");
const { rows } = require("../../test/helpers/mockDb");

const CTX = {
  companyId: 2, userId: 10, ip: "10.0.0.1", userAgent: "jest",
};

function person(overrides = {}) {
  return {
    id: 22,
    name: "Asha Rao",
    role_code: "MANAGER",
    is_active: true,
    designation_level: 2,
    designation_name: "RSM",
    ...overrides,
  };
}

const designation = (overrides = {}) => ({
  id: 8, name: "ASM", level: 3, access_role: "MANAGER", ...overrides,
});

beforeEach(() => {
  db.reset();
  [teamRepository, territoryRepository, designationRepository].forEach((repo) => {
    Object.values(repo).forEach((fn) => fn.mockReset());
  });
  getFeatures.mockResolvedValue({ territory: false });
  teamRepository.peopleBasics.mockResolvedValue([person()]);
  teamRepository.isBelow.mockResolvedValue(false);
});

describe("team.service checkPlacement: designation, HQ and areas", () => {
  it("accepts an empty placement without touching the database", async () => {
    // Arrange / Act
    await service.checkPlacement(2, "employee", 30, {});

    // Assert
    expect(designationRepository.findById).not.toHaveBeenCalled();
    expect(teamRepository.countKnown).not.toHaveBeenCalled();
    expect(teamRepository.peopleBasics).not.toHaveBeenCalled();
  });

  it("refuses a designation of another company", async () => {
    // Arrange
    designationRepository.findById.mockResolvedValue(null);

    // Act / Assert
    await expect(service.checkPlacement(2, "employee", 30, { designationId: 99 }))
      .rejects.toMatchObject({
        status: 400,
        errorCode: "VALIDATION_FAILED",
        message: "Choose one of your company's designations.",
      });
    expect(designationRepository.findById).toHaveBeenCalledWith(2, 99);
  });

  it.each([
    ["employee", "MANAGER", "ASM is a manager designation."],
    ["manager", "EMPLOYEE", "ASM is an employee designation."],
  ])("refuses a designation that does not suit a %s", async (kind, access, message) => {
    // Arrange
    designationRepository.findById.mockResolvedValue(designation({ access_role: access }));

    // Act / Assert
    await expect(service.checkPlacement(2, kind, 30, { designationId: 8 }))
      .rejects.toThrow(message);
  });

  it("checks the HQ and the unique areas are the company's", async () => {
    // Arrange
    teamRepository.countKnown.mockResolvedValueOnce(1).mockResolvedValueOnce(2);

    // Act
    await service.checkPlacement(2, "employee", 30, { branchId: "3", areaIds: ["4", 5, 4] });

    // Assert
    expect(teamRepository.countKnown).toHaveBeenNthCalledWith(1, 2, "branches", [3]);
    expect(teamRepository.countKnown).toHaveBeenNthCalledWith(2, 2, "areas", [4, 5]);
  });

  it("refuses an unknown HQ", async () => {
    // Arrange
    teamRepository.countKnown.mockResolvedValue(0);

    // Act / Assert
    await expect(service.checkPlacement(2, "employee", 30, { branchId: 99 }))
      .rejects.toThrow("Choose a valid HQ.");
  });

  it("refuses unknown areas but accepts an empty list", async () => {
    // Arrange
    teamRepository.countKnown.mockResolvedValue(1);

    // Act
    const empty = service.checkPlacement(2, "employee", 30, { areaIds: [] });
    const unknown = service.checkPlacement(2, "employee", 30, { areaIds: [4, 99] });

    // Assert
    await expect(empty).resolves.toBeUndefined();
    await expect(unknown).rejects.toThrow("Choose valid areas.");
    expect(teamRepository.countKnown).toHaveBeenCalledTimes(1);
  });
});

describe("team.service checkPlacement: reports to", () => {
  it("accepts an active manager higher up", async () => {
    // Arrange
    designationRepository.findById.mockResolvedValue(designation());

    // Act
    await service.checkPlacement(2, "manager", 21, { managerId: "22", designationId: 8 });

    // Assert
    expect(teamRepository.peopleBasics).toHaveBeenCalledWith(2, [22]);
    expect(teamRepository.isBelow).toHaveBeenCalledWith(2, 21, 22);
  });

  it("refuses someone reporting to themselves", async () => {
    // Arrange / Act / Assert
    await expect(service.checkPlacement(2, "manager", 21, { managerId: "21" }))
      .rejects.toThrow("Someone cannot report to themselves.");
    expect(teamRepository.peopleBasics).not.toHaveBeenCalled();
  });

  it.each([
    ["missing", []],
    ["not a manager", [person({ role_code: "EMPLOYEE" })]],
    ["inactive", [person({ is_active: false })]],
  ])("refuses a manager who is %s", async (_label, found) => {
    // Arrange
    teamRepository.peopleBasics.mockResolvedValue(found);

    // Act / Assert
    await expect(service.checkPlacement(2, "employee", 30, { managerId: 22 }))
      .rejects.toThrow("Choose an active manager of this company for \"Reports to\".");
  });

  it("refuses a manager who already reports to the person (a loop)", async () => {
    // Arrange
    teamRepository.isBelow.mockResolvedValue(true);

    // Act / Assert
    await expect(service.checkPlacement(2, "manager", 21, { managerId: 22 }))
      .rejects.toThrow("Asha Rao already reports to this person, so this would make a loop.");
  });

  it("does not look for loops for an employee or a new manager", async () => {
    // Arrange / Act
    await service.checkPlacement(2, "employee", 30, { managerId: 22 });
    await service.checkPlacement(2, "manager", null, { managerId: 22 });

    // Assert
    expect(teamRepository.isBelow).not.toHaveBeenCalled();
  });

  it("refuses a manager at the same level or lower", async () => {
    // Arrange
    designationRepository.findById.mockResolvedValue(designation({ name: "RSM", level: 2 }));

    // Act / Assert
    await expect(service.checkPlacement(2, "manager", null, { managerId: 22, designationId: 8 }))
      .rejects.toThrow("A RSM can only report to someone higher up than RSM.");
  });

  it.each([
    ["a manager without a designation", { designation_level: null }],
    ["a manager with an unknown level", { designation_level: undefined }],
  ])("accepts %s whatever the person's level", async (_label, overrides) => {
    // Arrange
    designationRepository.findById.mockResolvedValue(designation({ level: 1 }));
    teamRepository.peopleBasics.mockResolvedValue([person(overrides)]);

    // Act / Assert
    await expect(service.checkPlacement(2, "manager", null, { managerId: 22, designationId: 8 }))
      .resolves.toBeUndefined();
  });
});

describe("team.service checkPlacement: a company admin as boss", () => {
  it("lets a manager report to an active company admin, whatever the designations", async () => {
    // Arrange
    teamRepository.peopleBasics.mockResolvedValue([
      person({ id: 10, role_code: "ADMIN", designation_level: null }),
    ]);
    designationRepository.findById.mockResolvedValue(designation({ level: 1 }));

    // Act / Assert
    await expect(service.checkPlacement(2, "manager", 21, { managerId: 10, designationId: 8 }))
      .resolves.toBeUndefined();
  });

  it("refuses a company admin as an employee's boss", async () => {
    // Arrange
    teamRepository.peopleBasics.mockResolvedValue([person({ id: 10, role_code: "ADMIN" })]);

    // Act / Assert
    await expect(service.checkPlacement(2, "employee", 30, { managerId: 10 }))
      .rejects.toThrow("Choose an active manager of this company for \"Reports to\".");
  });

  it("refuses an employee as a manager's boss, naming both allowed roles", async () => {
    // Arrange
    teamRepository.peopleBasics.mockResolvedValue([person({ role_code: "EMPLOYEE" })]);

    // Act / Assert
    await expect(service.checkPlacement(2, "manager", null, { managerId: 22 }))
      .rejects.toThrow("Choose an active company admin or manager of this company");
  });
});

describe("team.service reportsToOptions", () => {
  const ADMIN = {
    id: 10, name: "Meera Shah", role_code: "ADMIN", designation_name: null,
  };
  const RSM = {
    id: 21, name: "Arjun Rao", role_code: "MANAGER", designation_name: "RSM",
  };
  const ASM = {
    id: 22, name: "Neha Joshi", role_code: "MANAGER", designation_name: "ASM",
  };

  it("offers an employee the company's managers", async () => {
    // Arrange
    teamRepository.reportsToCandidates.mockResolvedValue([RSM]);

    // Act
    const options = await service.reportsToOptions(2, "EMPLOYEE");

    // Assert
    expect(teamRepository.reportsToCandidates).toHaveBeenCalledWith(2, ["MANAGER"]);
    expect(options).toEqual([{
      id: 21, name: "Arjun Rao", roleCode: "MANAGER", designationName: "RSM",
    }]);
  });

  it("offers a manager only the company admins without team levels", async () => {
    // Arrange
    getFeatures.mockResolvedValue({ teamLevels: false });
    teamRepository.reportsToCandidates.mockResolvedValue([ADMIN]);

    // Act
    const options = await service.reportsToOptions(2, "MANAGER");

    // Assert
    expect(teamRepository.reportsToCandidates).toHaveBeenCalledWith(2, ["ADMIN"]);
    expect(options.map((o) => o.roleCode)).toEqual(["ADMIN"]);
  });

  it("offers admins and managers with team levels, minus the person and their team", async () => {
    // Arrange
    getFeatures.mockResolvedValue({ teamLevels: true });
    teamRepository.reportsToCandidates.mockResolvedValue([ADMIN, RSM, ASM]);
    teamRepository.teamOf.mockResolvedValue([22]);

    // Act
    const options = await service.reportsToOptions(2, "MANAGER", 21);

    // Assert
    expect(teamRepository.reportsToCandidates).toHaveBeenCalledWith(2, ["ADMIN", "MANAGER"]);
    expect(teamRepository.teamOf).toHaveBeenCalledWith(2, 21);
    expect(options.map((o) => o.id)).toEqual([10]);
  });
});

describe("team.service saveAreas", () => {
  it("does nothing when no area list is sent", async () => {
    // Arrange / Act
    const result = await service.saveAreas(CTX, 30, undefined);

    // Assert
    expect(result).toBeNull();
    expect(db.calls).toHaveLength(0);
    expect(getFeatures).not.toHaveBeenCalled();
  });

  it("sets the person's areas without syncing clients while territory is off", async () => {
    // Arrange
    db.reset([rows({ area_id: 4 })]);

    // Act
    const result = await service.saveAreas(CTX, "30", ["5", 6, 5]);

    // Assert
    expect(result).toEqual({ added: 0, removed: 0 });
    expect(db.calls[1].text).toContain("FROM area_assignments");
    expect(db.calls[1].params).toEqual({ companyId: 2, personId: 30 });
    expect(teamRepository.setUserAreas)
      .toHaveBeenCalledWith(2, 30, [5, 6], 10, expect.anything());
    expect(territoryRepository.syncAreaAssignments).not.toHaveBeenCalled();
    expect(db.transactionLog()).toEqual(["BEGIN", "COMMIT"]);
  });

  it("syncs the clients of every area left or joined when territory is on", async () => {
    // Arrange
    getFeatures.mockResolvedValue({ territory: true });
    db.reset([rows({ area_id: 4 }, { area_id: 5 })]);
    territoryRepository.syncAreaAssignments.mockResolvedValue({ added: 1, removed: 2 });

    // Act
    const result = await service.saveAreas(CTX, 30, [5, 6]);

    // Assert
    expect(result).toEqual({ added: 1, removed: 2 });
    expect(territoryRepository.syncAreaAssignments)
      .toHaveBeenCalledWith(2, { areaIds: [4, 5, 6] }, 10, expect.anything());
  });
});

describe("team.service tree", () => {
  it("maps people to the tree DTO with empty defaults", async () => {
    // Arrange
    teamRepository.listTeam.mockResolvedValue([{
      id: 30, name: "Rep A", email: "a@x.test", is_active: 1, role_code: "EMPLOYEE",
    }]);

    // Act
    const tree = await service.tree(2);

    // Assert
    expect(teamRepository.listTeam).toHaveBeenCalledWith(2);
    expect(tree).toEqual([{
      id: 30,
      name: "Rep A",
      email: "a@x.test",
      managerId: null,
      isActive: true,
      roleCode: "EMPLOYEE",
      designationId: null,
      designationName: null,
      designationLevel: null,
      branchId: null,
      branchName: null,
      areaCount: 0,
      clientCount: 0,
    }]);
  });
});

describe("team.service takeOver", () => {
  const COUNTS = {
    areas: 1, clients: 2, visits: 3, reports: 0,
  };

  beforeEach(() => {
    teamRepository.peopleBasics.mockResolvedValue([
      person({ id: 30, role_code: "EMPLOYEE" }),
      person({ id: 23, name: "New Rep" }),
    ]);
    teamRepository.takeOver.mockResolvedValue(COUNTS);
  });

  it("refuses the same person on both sides", async () => {
    // Arrange / Act / Assert
    await expect(service.takeOver(CTX, { fromUserId: 30, toUserId: 30 }))
      .rejects.toThrow("Choose two different people.");
    expect(teamRepository.peopleBasics).not.toHaveBeenCalled();
  });

  it.each([
    ["someone outside the company", [person({ id: 30, role_code: "EMPLOYEE" })]],
    ["an admin", [person({ id: 30, role_code: "ADMIN" }), person({ id: 23 })]],
  ])("refuses %s", async (_label, found) => {
    // Arrange
    teamRepository.peopleBasics.mockResolvedValue(found);

    // Act / Assert
    await expect(service.takeOver(CTX, { fromUserId: 30, toUserId: 23 }))
      .rejects.toThrow("Choose a manager or employee of this company on both sides.");
  });

  it("refuses an inactive replacement", async () => {
    // Arrange
    teamRepository.peopleBasics.mockResolvedValue([
      person({ id: 30 }), person({ id: 23, name: "New Rep", is_active: false }),
    ]);

    // Act / Assert
    await expect(service.takeOver(CTX, { fromUserId: 30, toUserId: 23 }))
      .rejects.toThrow("New Rep is inactive. Activate them first.");
    expect(teamRepository.takeOver).not.toHaveBeenCalled();
  });

  it("moves the work in one transaction and audits the counts", async () => {
    // Arrange / Act
    const moved = await service.takeOver(CTX, { fromUserId: 30, toUserId: 23 });

    // Assert
    expect(moved).toEqual(COUNTS);
    expect(teamRepository.peopleBasics).toHaveBeenCalledWith(2, [30, 23]);
    expect(teamRepository.takeOver).toHaveBeenCalledWith(2, 30, 23, 10, expect.anything(), {
      moveReports: expect.any(Boolean),
    });
    expect(territoryRepository.syncAreaAssignments).not.toHaveBeenCalled();
    expect(db.transactionLog()).toEqual(["BEGIN", "COMMIT"]);
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "TEAM_TAKEN_OVER",
      entityType: "User",
      entityId: 23,
      oldValue: { fromUserId: 30 },
      newValue: COUNTS,
    }));
  });

  it("re-syncs area clients when territory is on", async () => {
    // Arrange
    getFeatures.mockResolvedValue({ territory: true });

    // Act
    await service.takeOver(CTX, { fromUserId: 30, toUserId: 23 });

    // Assert
    expect(territoryRepository.syncAreaAssignments)
      .toHaveBeenCalledWith(2, {}, 10, expect.anything());
  });
});
