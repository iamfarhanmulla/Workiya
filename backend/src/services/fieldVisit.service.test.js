jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/fieldVisit.repository");
jest.mock("../repositories/clientChangeData.repository");
jest.mock("../repositories/tourRules.repository");
jest.mock("./audit.service");
jest.mock("./tourProgramPlan");

const fieldVisitRepository = require("../repositories/fieldVisit.repository");
const dataRepository = require("../repositories/clientChangeData.repository");
const tourRulesRepository = require("../repositories/tourRules.repository");
const auditService = require("./audit.service");
const { tourRules } = require("./tourProgramPlan");
const service = require("./fieldVisit.service");
const { USERS } = require("../../test/helpers/apiHarness");

const CONTEXT = { user: USERS.employee, ip: "1.1.1.1", userAgent: "ua" };
const LISTED = {
  id: 4, list_status: "LISTED", is_active: true, created_by: 10,
};

beforeEach(() => {
  tourRules.mockResolvedValue({ activityTypeId: null });
  tourRulesRepository.listActivityTypes.mockResolvedValue([{ id: 3 }, { id: 8 }]);
  dataRepository.findAccount.mockResolvedValue(LISTED);
  fieldVisitRepository.isAssigned.mockResolvedValue(true);
  fieldVisitRepository.openToday.mockResolvedValue(false);
  fieldVisitRepository.insert.mockResolvedValue(77);
});

describe("fieldVisit.service", () => {
  it("adds a visit for an own listed client and audits it", async () => {
    // Act
    const result = await service.addVisit(CONTEXT, { accountId: 4 });

    // Assert
    expect(result).toEqual({ activityId: 77, accountId: 4 });
    expect(fieldVisitRepository.insert).toHaveBeenCalledWith(expect.anything(), {
      companyId: 2, accountId: 4, userId: 30, activityTypeId: 3,
    });
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "ACTIVITY_CREATED", entityId: 77, performedBy: 30,
    }));
  });

  it("uses the visit type the plan rules name", async () => {
    // Arrange
    tourRules.mockResolvedValue({ activityTypeId: 8 });

    // Act / Assert
    expect(await service.visitTypeFor(2)).toBe(8);
  });

  it("needs a visit type", async () => {
    // Arrange
    tourRulesRepository.listActivityTypes.mockResolvedValue([]);

    // Act
    const error = await service.visitTypeFor(2).catch((e) => e);

    // Assert
    expect(error.status).toBe(409);
  });

  it("refuses a second open visit today", async () => {
    // Arrange
    fieldVisitRepository.openToday.mockResolvedValue(true);

    // Act
    const error = await service.addVisit(CONTEXT, { accountId: 4 }).catch((e) => e);

    // Assert
    expect(error.errorCode).toBe("VISIT_ALREADY_OPEN");
  });

  it.each([
    [null, false],
    [{ ...LISTED, list_status: "PENDING", created_by: 30 }, true],
    [{ ...LISTED, list_status: "PENDING", created_by: 31 }, false],
    [{ ...LISTED, list_status: "REJECTED" }, false],
    [{ ...LISTED, is_active: false }, false],
  ])("decides whether %p can be visited", async (account, expected) => {
    // Act / Assert
    expect(await service.visitable(2, USERS.employee, account)).toBe(expected);
  });
});
