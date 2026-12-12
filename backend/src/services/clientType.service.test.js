jest.mock("../repositories/clientType.repository");
jest.mock("./audit.service");

const clientTypeRepository = require("../repositories/clientType.repository");
const auditService = require("./audit.service");
const service = require("./clientType.service");

const CTX = {
  companyId: 2, userId: 10, ip: "10.0.0.1", userAgent: "jest",
};

function typeRow(overrides = {}) {
  return {
    id: 7,
    code: "DOCTOR",
    singular: "Doctor",
    plural: "Doctors",
    icon: "stethoscope",
    client_count: 0,
    ...overrides,
  };
}

function categoryRow(overrides = {}) {
  return {
    id: 11,
    client_type_id: 7,
    name: "VIP",
    visits_per_month: 3,
    color: "purple",
    client_count: 0,
    ...overrides,
  };
}

const uniqueViolation = () => Object.assign(new Error("duplicate"), { code: "23505" });

beforeEach(() => {
  Object.values(clientTypeRepository).forEach((fn) => fn.mockReset());
});

describe("clientType.service list", () => {
  it("nests each type's categories under it", async () => {
    // Arrange
    clientTypeRepository.listTypes.mockResolvedValue([
      typeRow({ client_count: 4 }),
      typeRow({
        id: 8,
        code: "CHEMIST",
        singular: "Chemist",
        plural: "Chemists",
        icon: undefined,
        client_count: undefined,
      }),
    ]);
    clientTypeRepository.listCategories.mockResolvedValue([
      categoryRow(),
      categoryRow({
        id: 12,
        client_type_id: 8,
        name: "A",
        visits_per_month: null,
        color: undefined,
        client_count: undefined,
      }),
    ]);

    // Act
    const list = await service.list(2);

    // Assert
    expect(list).toEqual([
      {
        id: 7,
        code: "DOCTOR",
        singular: "Doctor",
        plural: "Doctors",
        icon: "stethoscope",
        clientCount: 4,
        categories: [{
          id: 11, clientTypeId: 7, name: "VIP", visitsPerMonth: 3, color: "purple", clientCount: 0,
        }],
      },
      {
        id: 8,
        code: "CHEMIST",
        singular: "Chemist",
        plural: "Chemists",
        icon: null,
        clientCount: 0,
        categories: [{
          id: 12, clientTypeId: 8, name: "A", visitsPerMonth: null, color: null, clientCount: 0,
        }],
      },
    ]);
  });
});

describe("clientType.service codeOf", () => {
  it.each([
    ["Medical store", "MEDICAL_STORE"],
    ["  Café / Bar  ", "CAFE_BAR"],
    ["!!!", "TYPE"],
    ["x".repeat(40), "X".repeat(30)],
  ])("turns %p into %p", (singular, code) => {
    // Arrange / Act
    const result = service.codeOf(singular);

    // Assert
    expect(result).toBe(code);
  });
});

describe("clientType.service types", () => {
  it("creates a type with a code from its name and audits it", async () => {
    // Arrange
    clientTypeRepository.insertType.mockResolvedValue(9);
    clientTypeRepository.findType.mockResolvedValue(typeRow({ id: 9, code: "MEDICAL_STORE" }));

    // Act
    const dto = await service.createType(CTX, { singular: "Medical store", plural: "Stores" });

    // Assert
    expect(clientTypeRepository.insertType).toHaveBeenCalledWith(2, {
      singular: "Medical store", plural: "Stores", code: "MEDICAL_STORE",
    }, 10);
    expect(dto).toMatchObject({ id: 9, categories: [] });
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "CLIENT_TYPE_CREATED", entityType: "ClientType", entityId: 9,
    }));
  });

  it("returns 409 for a duplicate type", async () => {
    // Arrange
    clientTypeRepository.insertType.mockRejectedValue(uniqueViolation());

    // Act / Assert
    await expect(service.createType(CTX, { singular: "Doctor", plural: "Doctors" }))
      .rejects.toMatchObject({ status: 409, message: "\"Doctor\" already exists." });
  });

  it("rethrows other errors", async () => {
    // Arrange
    clientTypeRepository.insertType.mockRejectedValue(new Error("db down"));

    // Act / Assert
    await expect(service.createType(CTX, { singular: "Doctor", plural: "Doctors" }))
      .rejects.toThrow("db down");
  });

  it("renames a type and audits before and after", async () => {
    // Arrange
    clientTypeRepository.findType
      .mockResolvedValueOnce(typeRow())
      .mockResolvedValueOnce(typeRow({ singular: "Physician" }));
    const body = { singular: "Physician", plural: "Physicians" };

    // Act
    const after = await service.updateType(CTX, 7, body);

    // Assert
    expect(clientTypeRepository.updateType).toHaveBeenCalledWith(2, 7, body, 10);
    expect(after.singular).toBe("Physician");
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "CLIENT_TYPE_UPDATED",
      oldValue: expect.objectContaining({ singular: "Doctor" }),
    }));
  });

  it("returns 404 when updating a type of another company", async () => {
    // Arrange
    clientTypeRepository.findType.mockResolvedValue(null);

    // Act / Assert
    await expect(service.updateType(CTX, 99, { singular: "X", plural: "Xs" }))
      .rejects.toMatchObject({ status: 404, message: "Client type not found." });
    expect(clientTypeRepository.updateType).not.toHaveBeenCalled();
  });

  it("deletes an empty type", async () => {
    // Arrange
    clientTypeRepository.findType.mockResolvedValue(typeRow());

    // Act
    await service.removeType(CTX, 7);

    // Assert
    expect(clientTypeRepository.softDeleteType).toHaveBeenCalledWith(2, 7, 10);
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "CLIENT_TYPE_DELETED", newValue: null,
    }));
  });

  it("refuses to delete a type that has clients", async () => {
    // Arrange
    clientTypeRepository.findType.mockResolvedValue(typeRow({ client_count: 2 }));

    // Act / Assert
    await expect(service.removeType(CTX, 7)).rejects.toMatchObject({
      status: 409, message: "2 clients are of this type. Move or delete them first.",
    });
    expect(clientTypeRepository.softDeleteType).not.toHaveBeenCalled();
  });
});

describe("clientType.service categories", () => {
  it("adds a category to a type of the company", async () => {
    // Arrange
    clientTypeRepository.findType.mockResolvedValue(typeRow());
    clientTypeRepository.insertCategory.mockResolvedValue(11);
    clientTypeRepository.findCategory.mockResolvedValue(categoryRow());
    const body = { name: "VIP", visitsPerMonth: 3 };

    // Act
    const dto = await service.createCategory(CTX, 7, body);

    // Assert
    expect(clientTypeRepository.insertCategory).toHaveBeenCalledWith(2, 7, body, 10);
    expect(dto).toMatchObject({ id: 11, clientTypeId: 7, visitsPerMonth: 3 });
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "CLIENT_CATEGORY_CREATED", entityType: "ClientCategory",
    }));
  });

  it("refuses a category for an unknown type", async () => {
    // Arrange
    clientTypeRepository.findType.mockResolvedValue(null);

    // Act / Assert
    await expect(service.createCategory(CTX, 99, { name: "A" })).rejects.toMatchObject({
      status: 404,
    });
    expect(clientTypeRepository.insertCategory).not.toHaveBeenCalled();
  });

  it("returns 409 for a duplicate category name", async () => {
    // Arrange
    clientTypeRepository.findType.mockResolvedValue(typeRow());
    clientTypeRepository.insertCategory.mockRejectedValue(uniqueViolation());

    // Act / Assert
    await expect(service.createCategory(CTX, 7, { name: "VIP" })).rejects.toMatchObject({
      status: 409, message: "\"VIP\" already exists.",
    });
  });

  it("updates a category and audits it", async () => {
    // Arrange
    clientTypeRepository.findCategory
      .mockResolvedValueOnce(categoryRow())
      .mockResolvedValueOnce(categoryRow({ visits_per_month: 4 }));

    // Act
    const after = await service.updateCategory(CTX, 11, { name: "VIP", visitsPerMonth: 4 });

    // Assert
    expect(after.visitsPerMonth).toBe(4);
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "CLIENT_CATEGORY_UPDATED",
    }));
  });

  it("returns 404 for an unknown category", async () => {
    // Arrange
    clientTypeRepository.findCategory.mockResolvedValue(null);

    // Act / Assert
    await expect(service.updateCategory(CTX, 99, { name: "A" })).rejects.toMatchObject({
      status: 404, message: "Category not found.",
    });
  });

  it("deletes an empty category", async () => {
    // Arrange
    clientTypeRepository.findCategory.mockResolvedValue(categoryRow());

    // Act
    await service.removeCategory(CTX, 11);

    // Assert
    expect(clientTypeRepository.softDeleteCategory).toHaveBeenCalledWith(2, 11, 10);
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "CLIENT_CATEGORY_DELETED",
    }));
  });

  it("refuses to delete a category with clients", async () => {
    // Arrange
    clientTypeRepository.findCategory.mockResolvedValue(categoryRow({ client_count: 5 }));

    // Act / Assert
    await expect(service.removeCategory(CTX, 11)).rejects.toMatchObject({
      status: 409, message: "5 clients are in this category. Move them first.",
    });
    expect(clientTypeRepository.softDeleteCategory).not.toHaveBeenCalled();
  });
});
