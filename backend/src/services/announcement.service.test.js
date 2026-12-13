jest.mock("../repositories/announcement.repository");
jest.mock("./audit.service");

const announcementRepository = require("../repositories/announcement.repository");
const auditService = require("./audit.service");
const service = require("./announcement.service");

const CTX = { userId: 1, ip: "10.0.0.1", userAgent: "jest" };
const BODY = {
  title: " Maintenance ",
  body: " Down on Sunday 2-3 am ",
  level: "WARNING",
  companyIds: [],
  roleCodes: ["ADMIN"],
};

beforeEach(() => {
  jest.resetAllMocks();
  announcementRepository.insert.mockResolvedValue(5);
  announcementRepository.findById.mockResolvedValue({ id: 5, title: "Maintenance" });
});

describe("announcement.service", () => {
  it("saves a new one, an empty company list meaning every company, and logs it", async () => {
    // Act
    await service.create(CTX, BODY);

    // Assert
    expect(announcementRepository.insert).toHaveBeenCalledWith({
      title: "Maintenance",
      body: "Down on Sunday 2-3 am",
      level: "WARNING",
      companyIds: null,
      roleCodes: ["ADMIN"],
      startsAt: null,
      endsAt: null,
      isActive: true,
    }, 1);
    expect(auditService.log.mock.calls[0][0]).toMatchObject({
      eventType: "ANNOUNCEMENT_CREATED", entityId: 5,
    });
  });

  it("edits and deletes, logging the old version", async () => {
    // Arrange
    announcementRepository.softDelete.mockResolvedValue(true);

    // Act
    await service.update(CTX, 5, { ...BODY, isActive: false });
    await service.remove(CTX, 5);

    // Assert
    expect(announcementRepository.update.mock.calls[0][1].isActive).toBe(false);
    expect(auditService.log.mock.calls.map((c) => c[0].eventType))
      .toEqual(["ANNOUNCEMENT_UPDATED", "ANNOUNCEMENT_DELETED"]);
    expect(auditService.log.mock.calls[1][0].oldValue).toEqual({ id: 5, title: "Maintenance" });
  });

  it("answers 404 for one that does not exist", async () => {
    // Arrange
    announcementRepository.findById.mockResolvedValue(null);

    // Act / Assert
    await expect(service.update(CTX, 9, BODY)).rejects.toMatchObject({ status: 404 });
    await expect(service.remove(CTX, 9)).rejects.toMatchObject({ status: 404 });
  });

  it("shows people theirs, never the Super Admin, and closes one", async () => {
    // Arrange
    announcementRepository.currentFor.mockResolvedValue([{ id: 5 }]);
    announcementRepository.list.mockResolvedValue([{ id: 5 }]);
    const manager = { id: 20, companyId: 2, roleCode: "MANAGER" };

    // Act / Assert
    expect(await service.currentFor(manager)).toEqual([{ id: 5 }]);
    expect(await service.currentFor({ id: 1, roleCode: "SUPER_ADMIN" })).toEqual([]);
    expect(await service.currentFor(null)).toEqual([]);
    expect(await service.list()).toEqual([{ id: 5 }]);
    await service.dismiss(manager, 5);
    expect(announcementRepository.dismiss).toHaveBeenCalledWith(5, 20);
  });
});
