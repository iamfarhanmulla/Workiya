jest.mock("../repositories/designation.repository");
jest.mock("./audit.service");

const designationRepository = require("../repositories/designation.repository");
const auditService = require("./audit.service");
const service = require("./designation.service");

const CTX = {
  companyId: 2, userId: 10, ip: "10.0.0.1", userAgent: "jest",
};

function row(overrides = {}) {
  return {
    id: 5, name: "ASM", level: 2, access_role: "MANAGER", people_count: 0, ...overrides,
  };
}

const uniqueViolation = () => Object.assign(new Error("duplicate"), { code: "23505" });

beforeEach(() => {
  Object.values(designationRepository).forEach((fn) => fn.mockReset());
});

describe("designation.service reads", () => {
  it("lists designations as DTOs, top first", async () => {
    // Arrange
    designationRepository.list.mockResolvedValue([
      row({
        id: 4, name: "RSM", level: 1, people_count: 2,
      }),
      row({ people_count: undefined }),
    ]);

    // Act
    const list = await service.list(2);

    // Assert
    expect(designationRepository.list).toHaveBeenCalledWith(2);
    expect(list).toEqual([
      {
        id: 4, name: "RSM", level: 1, accessRole: "MANAGER", peopleCount: 2,
      },
      {
        id: 5, name: "ASM", level: 2, accessRole: "MANAGER", peopleCount: 0,
      },
    ]);
  });

  it("returns 404 for a designation of another company", async () => {
    // Arrange
    designationRepository.findById.mockResolvedValue(null);

    // Act / Assert
    await expect(service.load(2, 99)).rejects.toMatchObject({ status: 404 });
    expect(designationRepository.findById).toHaveBeenCalledWith(2, 99);
  });
});

describe("designation.service create and update", () => {
  it("creates a designation and audits it", async () => {
    // Arrange
    designationRepository.insert.mockResolvedValue(5);
    designationRepository.findById.mockResolvedValue(row());
    const body = { name: "ASM", accessRole: "MANAGER" };

    // Act
    const dto = await service.create(CTX, body);

    // Assert
    expect(designationRepository.insert).toHaveBeenCalledWith(2, body, 10);
    expect(dto).toMatchObject({ id: 5, accessRole: "MANAGER" });
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "DESIGNATION_CREATED", entityId: 5, oldValue: null, newValue: dto,
    }));
  });

  it("returns 409 with the name on a duplicate", async () => {
    // Arrange
    designationRepository.insert.mockRejectedValue(uniqueViolation());

    // Act / Assert
    await expect(service.create(CTX, { name: "ASM", accessRole: "MANAGER" }))
      .rejects.toMatchObject({
        status: 409, errorCode: "CONFLICT", message: "\"ASM\" already exists.",
      });
    expect(auditService.log).not.toHaveBeenCalled();
  });

  it("rethrows other database errors", async () => {
    // Arrange
    designationRepository.insert.mockRejectedValue(new Error("db down"));

    // Act / Assert
    await expect(service.create(CTX, { name: "ASM", accessRole: "MANAGER" }))
      .rejects.toThrow("db down");
  });

  it("renames a designation people hold when its access stays", async () => {
    // Arrange
    designationRepository.findById
      .mockResolvedValueOnce(row({ people_count: 3 }))
      .mockResolvedValueOnce(row({ name: "Area Manager", people_count: 3 }));
    const body = { name: "Area Manager", accessRole: "MANAGER" };

    // Act
    const after = await service.update(CTX, 5, body);

    // Assert
    expect(designationRepository.update).toHaveBeenCalledWith(2, 5, body, 10);
    expect(after.name).toBe("Area Manager");
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "DESIGNATION_UPDATED",
      oldValue: expect.objectContaining({ name: "ASM" }),
      newValue: after,
    }));
  });

  it("refuses to change the access of a designation people hold", async () => {
    // Arrange
    designationRepository.findById.mockResolvedValue(row({ people_count: 3 }));

    // Act
    const run = service.update(CTX, 5, { name: "ASM", accessRole: "EMPLOYEE" });

    // Assert
    await expect(run).rejects.toMatchObject({
      status: 409, message: "3 people have this designation, so its access cannot change.",
    });
    expect(designationRepository.update).not.toHaveBeenCalled();
  });

  it("changes the access of a designation nobody holds", async () => {
    // Arrange
    designationRepository.findById
      .mockResolvedValueOnce(row())
      .mockResolvedValueOnce(row({ access_role: "EMPLOYEE" }));

    // Act
    const after = await service.update(CTX, 5, { name: "ASM", accessRole: "EMPLOYEE" });

    // Assert
    expect(after.accessRole).toBe("EMPLOYEE");
  });
});

describe("designation.service reorder", () => {
  beforeEach(() => {
    designationRepository.list.mockResolvedValue([row({ id: 4 }), row({ id: 5 })]);
  });

  it("saves the new order when every designation is sent once", async () => {
    // Arrange / Act
    await service.reorder(CTX, [5, 4]);

    // Assert
    expect(designationRepository.reorder).toHaveBeenCalledWith(2, [5, 4], 10);
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "DESIGNATIONS_REORDERED", entityId: 2,
    }));
  });

  it.each([
    [[5]],
    [[5, 4, 6]],
    [[5, 6]],
  ])("refuses an incomplete or unknown list %p", async (ids) => {
    // Arrange / Act
    const run = service.reorder(CTX, ids);

    // Assert
    await expect(run).rejects.toMatchObject({ status: 400, errorCode: "VALIDATION_FAILED" });
    expect(designationRepository.reorder).not.toHaveBeenCalled();
  });
});

describe("designation.service remove", () => {
  it("soft-deletes an unused designation and audits it", async () => {
    // Arrange
    designationRepository.findById.mockResolvedValue(row());
    designationRepository.softDelete.mockResolvedValue(true);

    // Act
    await service.remove(CTX, 5);

    // Assert
    expect(designationRepository.softDelete).toHaveBeenCalledWith(2, 5, 10);
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "DESIGNATION_DELETED", newValue: null,
    }));
  });

  it("refuses to delete a designation people hold", async () => {
    // Arrange
    designationRepository.findById.mockResolvedValue(row({ people_count: 1 }));

    // Act / Assert
    await expect(service.remove(CTX, 5)).rejects.toMatchObject({ status: 409 });
    expect(designationRepository.softDelete).not.toHaveBeenCalled();
  });

  it("returns 404 when the row was deleted meanwhile", async () => {
    // Arrange
    designationRepository.findById.mockResolvedValue(row());
    designationRepository.softDelete.mockResolvedValue(false);

    // Act / Assert
    await expect(service.remove(CTX, 5)).rejects.toMatchObject({ status: 404 });
    expect(auditService.log).not.toHaveBeenCalled();
  });
});
