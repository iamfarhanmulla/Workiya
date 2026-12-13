jest.mock("../repositories/company.repository");
jest.mock("./companyModule.service");

const companies = require("../repositories/company.repository");
const companyModuleService = require("./companyModule.service");
const service = require("./companyPage.service");

const ROW = {
  Id: 2,
  Name: "Medilife",
  IsActive: true,
  Industry: "PHARMA",
  AdminState: "ACTIVE",
  UserLimit: 50,
  SeatCount: 12,
  CreatedAtUtc: new Date(),
  LastSignInAt: new Date("2026-12-14T05:00:00Z"),
};
const COUNTS = {
  clients: 40, visitsThisMonth: 9, visitsDone: 120, admins: 1, managers: 2, employees: 9,
};

beforeEach(() => {
  jest.resetAllMocks();
  companies.findWithHealth.mockResolvedValue(ROW);
  companies.pageCounts.mockResolvedValue(COUNTS);
  companyModuleService.enabledKeys.mockResolvedValue(["PEOPLE", "CLIENTS", "VISITS", "REPORTS"]);
});

describe("companyPage.overview", () => {
  it("gives the company, its numbers, places left and a finished checklist", async () => {
    // Act
    const page = await service.overview(2);

    // Assert
    expect(page.company)
      .toMatchObject({ Name: "Medilife", Modules: ["REPORTS"], Health: "ACTIVE" });
    expect(page.stats).toEqual({
      people: 12, clients: 40, visitsThisMonth: 9, lastSignInAt: ROW.LastSignInAt,
    });
    expect(page.roles).toEqual({ admins: 1, managers: 2, employees: 9 });
    expect(page.seats).toEqual({ used: 12, limit: 50, left: 38 });
    expect(page.checklist.every((step) => step.done)).toBe(true);
  });

  it("shows what a new company still has to do", async () => {
    // Arrange
    companies.findWithHealth.mockResolvedValue({
      ...ROW, AdminState: "PENDING", Industry: null, UserLimit: null,
    });
    companies.pageCounts.mockResolvedValue({
      clients: 0, visitsThisMonth: 0, visitsDone: 0, admins: 1, managers: 0, employees: 0,
    });

    // Act
    const page = await service.overview(2);

    // Assert
    expect(page.checklist.filter((s) => !s.done).map((s) => s.key)).toEqual([
      "ADMIN_JOINED", "INDUSTRY_SET", "PEOPLE_ADDED", "CLIENTS_ADDED", "FIRST_VISIT",
    ]);
    expect(page.seats.left).toBeNull();
  });

  it("answers 404 for a company that does not exist", async () => {
    // Arrange
    companies.findWithHealth.mockResolvedValue(null);

    // Act / Assert
    await expect(service.overview(99)).rejects.toMatchObject({ status: 404 });
  });
});
