jest.mock("../repositories/adminUser.repository");
jest.mock("../repositories/company.repository");
jest.mock("./audit.service");

const adminUsers = require("../repositories/adminUser.repository");
const companies = require("../repositories/company.repository");
const auditService = require("./audit.service");
const changeAudit = require("./changeAudit");

const REQ = { user: { id: 1 }, ip: "10.0.0.1", get: () => "jest-agent" };
const PERSON = {
  companyId: 2, role: "EMPLOYEE", email: "eve@globex.test", firstName: "Eve", isActive: true,
};

beforeEach(() => jest.resetAllMocks());

describe("changeAudit.changes", () => {
  it("keeps only the fields that differ", () => {
    // Act / Assert
    expect(changeAudit.changes({ a: 1, b: 2, c: null }, { a: 1, b: 3, c: undefined }))
      .toEqual({ oldValue: { b: 2 }, newValue: { b: 3 } });
    expect(changeAudit.changes({ a: 1 }, { a: 1 })).toBeNull();
  });
});

describe("changeAudit.person", () => {
  it("records a new person with everything about them", async () => {
    // Arrange
    adminUsers.auditSnapshot.mockResolvedValue(PERSON);

    // Act
    await changeAudit.person(REQ, "created", 30);

    // Assert
    expect(auditService.log).toHaveBeenCalledWith({
      eventType: "USER_CREATED",
      entityType: "User",
      entityId: 30,
      companyId: 2,
      oldValue: null,
      newValue: PERSON,
      performedBy: 1,
      ipAddress: "10.0.0.1",
      userAgent: "jest-agent",
    });
  });

  it("records only what an edit changed, and nothing when it changed nothing", async () => {
    // Arrange
    adminUsers.auditSnapshot.mockResolvedValueOnce({ ...PERSON, firstName: "Evelyn" })
      .mockResolvedValueOnce(PERSON);

    // Act
    await changeAudit.person(REQ, "updated", 30, PERSON);
    await changeAudit.person(REQ, "updated", 30, PERSON);

    // Assert
    expect(auditService.log).toHaveBeenCalledTimes(1);
    expect(auditService.log.mock.calls[0][0]).toMatchObject({
      eventType: "USER_UPDATED",
      oldValue: { firstName: "Eve" },
      newValue: { firstName: "Evelyn" },
    });
  });

  it("records a status change and a deletion", async () => {
    // Arrange
    adminUsers.auditSnapshot.mockResolvedValue({ ...PERSON, isActive: false });

    // Act
    await changeAudit.person(REQ, "status", 30, PERSON);
    await changeAudit.person(REQ, "deleted", 30, PERSON);

    // Assert
    expect(auditService.log.mock.calls[0][0]).toMatchObject({
      eventType: "USER_STATUS_CHANGED", oldValue: { isActive: true }, newValue: { isActive: false },
    });
    expect(auditService.log.mock.calls[1][0]).toMatchObject({
      eventType: "USER_DELETED", oldValue: PERSON, newValue: { isDeleted: true }, companyId: 2,
    });
  });

  it("never fails the change when the audit cannot be written", async () => {
    // Arrange
    adminUsers.auditSnapshot.mockRejectedValue(new Error("db down"));

    // Act / Assert
    await expect(changeAudit.person(REQ, "created", 30)).resolves.toBeUndefined();
    await expect(changeAudit.personBefore(30)).resolves.toBeNull();
  });
});

describe("changeAudit.company", () => {
  const ROW = {
    Name: "Medilife", Key: "medilife", City: "Pune", Plan: "STARTUP", IsActive: true, TotalUsers: 4,
  };

  it("records a new company with its industry, without the list's counts", async () => {
    // Arrange
    companies.findById.mockResolvedValue(ROW);

    // Act
    await changeAudit.company(REQ, "created", 5, null, { industry: "PHARMA" });

    // Assert
    const entry = auditService.log.mock.calls[0][0];
    expect(entry).toMatchObject({
      eventType: "COMPANY_CREATED", entityType: "Company", entityId: 5, companyId: 5,
    });
    expect(entry.newValue).toMatchObject({ name: "Medilife", plan: "STARTUP", industry: "PHARMA" });
    expect(entry.newValue.TotalUsers).toBeUndefined();
  });

  it("records what an edit and a status change changed", async () => {
    // Arrange
    companies.findById.mockResolvedValueOnce(ROW)
      .mockResolvedValueOnce({ ...ROW, City: "Mumbai" })
      .mockResolvedValueOnce({ ...ROW, City: "Mumbai", IsActive: false });

    // Act
    const before = await changeAudit.companyBefore(5);
    await changeAudit.company(REQ, "updated", 5, before);
    await changeAudit.company(REQ, "status", 5, { ...before, city: "Mumbai" });

    // Assert
    expect(auditService.log.mock.calls[0][0]).toMatchObject({
      eventType: "COMPANY_UPDATED", oldValue: { city: "Pune" }, newValue: { city: "Mumbai" },
    });
    expect(auditService.log.mock.calls[1][0]).toMatchObject({
      eventType: "COMPANY_STATUS_CHANGED", newValue: { isActive: false },
    });
  });

  it("records a deleted company from what it was before", async () => {
    // Act
    await changeAudit.company(REQ, "deleted", 5, { name: "Medilife" });

    // Assert
    expect(companies.findById).not.toHaveBeenCalled();
    expect(auditService.log.mock.calls[0][0]).toMatchObject({
      eventType: "COMPANY_DELETED", oldValue: { name: "Medilife" }, newValue: { isDeleted: true },
    });
  });
});
