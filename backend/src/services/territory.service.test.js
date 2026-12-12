jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/territory.repository");
jest.mock("../repositories/accountAssignment.repository");
jest.mock("./companySetup.service");
jest.mock("./audit.service");

const db = require("../config/db");
const territoryRepository = require("../repositories/territory.repository");
const assignmentRepository = require("../repositories/accountAssignment.repository");
const { getFeatures } = require("./companySetup.service");
const auditService = require("./audit.service");
const service = require("./territory.service");

const CTX = {
  companyId: 2, userId: 10, ip: "10.0.0.1", userAgent: "jest",
};

function branchRow(overrides = {}) {
  return {
    id: 3,
    name: "Nashik 1",
    state: "MH",
    is_active: true,
    area_count: 0,
    people_count: 0,
    client_count: 0,
    ...overrides,
  };
}

function areaRow(overrides = {}) {
  return {
    id: 6,
    branch_id: 3,
    branch_name: "Nashik 1",
    name: "Ozar",
    area_type: "DAY_TRIP",
    distance_km: "25.5",
    is_active: true,
    client_count: 0,
    people: [{ id: 30, name: "Rep A" }],
    ...overrides,
  };
}

const uniqueViolation = () => Object.assign(new Error("duplicate"), { code: "23505" });

beforeEach(() => {
  db.reset();
  [territoryRepository, assignmentRepository].forEach((repo) => {
    Object.values(repo).forEach((fn) => fn.mockReset());
  });
  getFeatures.mockResolvedValue({ territory: false, teamLevels: false, categories: false });
  assignmentRepository.findAssignableUserIds
    .mockImplementation(async (_c, ids) => [...new Set(ids)]);
  territoryRepository.findBranch.mockResolvedValue(branchRow());
  territoryRepository.findArea.mockResolvedValue(areaRow());
});

describe("territory.service summary and lists", () => {
  it("fills area types that have no areas with 0", async () => {
    // Arrange
    territoryRepository.summary.mockResolvedValue({
      branches: 2,
      areas: 3,
      by_type: { LOCAL: 2, OVERNIGHT: 1 },
      areas_without_people: 1,
      clients: 10,
      clients_placed: 7,
    });

    // Act
    const summary = await service.summary(2);

    // Assert
    expect(summary).toEqual({
      branches: 2,
      areas: 3,
      areasByType: { LOCAL: 2, DAY_TRIP: 0, OVERNIGHT: 1 },
      areasWithoutPeople: 1,
      clients: 10,
      clientsPlaced: 7,
    });
  });

  it("reads a company without areas", async () => {
    // Arrange
    territoryRepository.summary.mockResolvedValue({ branches: 0, areas: 0, by_type: null });

    // Act
    const summary = await service.summary(2);

    // Assert
    expect(summary.areasByType).toEqual({ LOCAL: 0, DAY_TRIP: 0, OVERNIGHT: 0 });
  });

  it("lists branches as DTOs with zero counts by default", async () => {
    // Arrange
    territoryRepository.listBranches.mockResolvedValue([branchRow({
      state: undefined,
      is_active: 0,
      area_count: undefined,
      people_count: 2,
      client_count: undefined,
    })]);

    // Act
    const list = await service.listBranches(2);

    // Assert
    expect(list).toEqual([{
      id: 3,
      name: "Nashik 1",
      state: null,
      isActive: false,
      areaCount: 0,
      peopleCount: 2,
      clientCount: 0,
    }]);
  });

  it("lists areas with a numeric distance and their people", async () => {
    // Arrange
    territoryRepository.listAreas.mockResolvedValue([
      areaRow(),
      areaRow({
        id: 7, distance_km: null, client_count: undefined, people: undefined,
      }),
    ]);

    // Act
    const list = await service.listAreas(2, { branchId: 3 });

    // Assert
    expect(territoryRepository.listAreas).toHaveBeenCalledWith(2, { branchId: 3 });
    expect(list[0]).toEqual({
      id: 6,
      branchId: 3,
      branchName: "Nashik 1",
      name: "Ozar",
      areaType: "DAY_TRIP",
      distanceKm: 25.5,
      isActive: true,
      clientCount: 0,
      people: [{ id: 30, name: "Rep A" }],
    });
    expect(list[1]).toMatchObject({ distanceKm: null, clientCount: 0, people: [] });
  });
});

describe("territory.service branches", () => {
  it("creates a branch and audits it", async () => {
    // Arrange
    territoryRepository.insertBranch.mockResolvedValue(3);

    // Act
    const dto = await service.createBranch(CTX, { name: "Nashik 1" });

    // Assert
    expect(territoryRepository.insertBranch).toHaveBeenCalledWith(2, { name: "Nashik 1" }, 10);
    expect(dto.id).toBe(3);
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "BRANCH_CREATED", entityType: "Branch", entityId: 3,
    }));
  });

  it("returns 409 for a duplicate branch name", async () => {
    // Arrange
    territoryRepository.insertBranch.mockRejectedValue(uniqueViolation());

    // Act / Assert
    await expect(service.createBranch(CTX, { name: "Nashik 1" })).rejects.toMatchObject({
      status: 409, message: "\"Nashik 1\" already exists.",
    });
  });

  it("rethrows other errors while saving a branch", async () => {
    // Arrange
    territoryRepository.updateBranch.mockRejectedValue(new Error("db down"));

    // Act / Assert
    await expect(service.updateBranch(CTX, 3, { name: "Nashik" })).rejects.toThrow("db down");
  });

  it("updates a branch and audits before and after", async () => {
    // Arrange
    territoryRepository.findBranch
      .mockResolvedValueOnce(branchRow())
      .mockResolvedValueOnce(branchRow({ name: "Nashik" }));

    // Act
    const after = await service.updateBranch(CTX, 3, { name: "Nashik" });

    // Assert
    expect(after.name).toBe("Nashik");
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "BRANCH_UPDATED", oldValue: expect.objectContaining({ name: "Nashik 1" }),
    }));
  });

  it("returns 404 for an unknown branch", async () => {
    // Arrange
    territoryRepository.findBranch.mockResolvedValue(null);

    // Act / Assert
    await expect(service.removeBranch(CTX, 99)).rejects.toMatchObject({
      status: 404, message: "HQ not found.",
    });
  });

  it("deletes an empty branch", async () => {
    // Arrange / Act
    await service.removeBranch(CTX, 3);

    // Assert
    expect(territoryRepository.softDeleteBranch).toHaveBeenCalledWith(2, 3, 10);
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "BRANCH_DELETED",
    }));
  });

  it.each([
    [{ area_count: 1 }],
    [{ people_count: 1 }],
  ])("refuses to delete a branch in use %p", async (counts) => {
    // Arrange
    territoryRepository.findBranch.mockResolvedValue(branchRow(counts));

    // Act / Assert
    await expect(service.removeBranch(CTX, 3)).rejects.toMatchObject({ status: 409 });
    expect(territoryRepository.softDeleteBranch).not.toHaveBeenCalled();
  });
});

describe("territory.service areas", () => {
  it("creates an area with its people, without syncing while territory is off", async () => {
    // Arrange
    territoryRepository.insertArea.mockResolvedValue(6);
    const body = { branchId: 3, name: "Ozar", userIds: [30, 30, 31] };

    // Act
    const result = await service.createArea(CTX, body);

    // Assert
    expect(territoryRepository.findBranch).toHaveBeenCalledWith(2, 3);
    expect(territoryRepository.insertArea)
      .toHaveBeenCalledWith(2, body, 10, expect.anything());
    expect(territoryRepository.setAreaPeople)
      .toHaveBeenCalledWith(2, 6, [30, 31], 10, expect.anything());
    expect(territoryRepository.syncAreaAssignments).not.toHaveBeenCalled();
    expect(result.sync).toEqual({ added: 0, removed: 0 });
    expect(result.area.id).toBe(6);
    expect(db.transactionLog()).toEqual(["BEGIN", "COMMIT"]);
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "AREA_CREATED", entityId: 6, newValue: result,
    }));
  });

  it("brings the area's clients in line when territory is on", async () => {
    // Arrange
    getFeatures.mockResolvedValue({ territory: true });
    territoryRepository.syncAreaAssignments.mockResolvedValue({ added: 2, removed: 1 });

    // Act
    const result = await service.updateArea(CTX, 6, { branchId: 3, name: "Ozar" });

    // Assert
    expect(territoryRepository.updateArea)
      .toHaveBeenCalledWith(2, 6, { branchId: 3, name: "Ozar" }, 10, expect.anything());
    expect(territoryRepository.insertArea).not.toHaveBeenCalled();
    expect(territoryRepository.setAreaPeople).not.toHaveBeenCalled();
    expect(territoryRepository.syncAreaAssignments)
      .toHaveBeenCalledWith(2, { areaIds: [6] }, 10, expect.anything());
    expect(result.sync).toEqual({ added: 2, removed: 1 });
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "AREA_UPDATED", oldValue: expect.objectContaining({ id: 6 }),
    }));
  });

  it("skips the branch check when no branch is sent", async () => {
    // Arrange / Act
    await service.updateArea(CTX, 6, { name: "Ozar" });

    // Assert
    expect(territoryRepository.findBranch).not.toHaveBeenCalled();
    expect(assignmentRepository.findAssignableUserIds).toHaveBeenCalledWith(2, []);
  });

  it("refuses people who are not active managers or employees of the company", async () => {
    // Arrange
    assignmentRepository.findAssignableUserIds.mockResolvedValue([30]);

    // Act
    const run = service.createArea(CTX, { branchId: 3, name: "Ozar", userIds: [30, 99] });

    // Assert
    await expect(run).rejects.toMatchObject({ status: 400, errorCode: "VALIDATION_FAILED" });
    expect(territoryRepository.insertArea).not.toHaveBeenCalled();
  });

  it("refuses an area in a branch of another company", async () => {
    // Arrange
    territoryRepository.findBranch.mockResolvedValue(null);

    // Act / Assert
    await expect(service.createArea(CTX, { branchId: 99, name: "Ozar" }))
      .rejects.toMatchObject({ status: 404 });
  });

  it("returns 409 and rolls back for a duplicate area name in the HQ", async () => {
    // Arrange
    territoryRepository.insertArea.mockRejectedValue(uniqueViolation());

    // Act
    const run = service.createArea(CTX, { branchId: 3, name: "Ozar" });

    // Assert
    await expect(run).rejects.toMatchObject({
      status: 409, message: "An area named \"Ozar\" already exists in this HQ.",
    });
    expect(db.transactionLog()).toEqual(["BEGIN", "ROLLBACK"]);
    expect(auditService.log).not.toHaveBeenCalled();
  });

  it("returns 404 when updating an unknown area", async () => {
    // Arrange
    territoryRepository.findArea.mockResolvedValue(null);

    // Act / Assert
    await expect(service.updateArea(CTX, 99, { name: "X" })).rejects.toMatchObject({
      status: 404, message: "Area not found.",
    });
  });

  it("deletes an empty area in a transaction", async () => {
    // Arrange / Act
    await service.removeArea(CTX, 6);

    // Assert
    expect(territoryRepository.softDeleteArea)
      .toHaveBeenCalledWith(2, 6, 10, expect.objectContaining({ query: expect.any(Function) }));
    expect(db.transactionLog()).toEqual(["BEGIN", "COMMIT"]);
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "AREA_DELETED",
    }));
  });

  it("refuses to delete an area that has clients", async () => {
    // Arrange
    territoryRepository.findArea.mockResolvedValue(areaRow({ client_count: 4 }));

    // Act / Assert
    await expect(service.removeArea(CTX, 6)).rejects.toMatchObject({
      status: 409, message: "4 clients are in this area. Move them first.",
    });
    expect(territoryRepository.softDeleteArea).not.toHaveBeenCalled();
  });

  it("syncs the whole company on the given transaction", async () => {
    // Arrange
    const tx = { query: jest.fn() };
    territoryRepository.syncAreaAssignments.mockResolvedValue({ added: 5, removed: 0 });

    // Act
    const result = await service.syncAll(2, 10, tx);

    // Assert
    expect(result).toEqual({ added: 5, removed: 0 });
    expect(territoryRepository.syncAreaAssignments).toHaveBeenCalledWith(2, {}, 10, tx);
  });

  it("syncs on the pool when no transaction is given", async () => {
    // Arrange / Act
    await service.syncAll(2, 10);

    // Assert
    expect(territoryRepository.syncAreaAssignments).toHaveBeenCalledWith(2, {}, 10, db);
  });
});
