jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/companyModule.repository");
jest.mock("../repositories/plan.repository");
jest.mock("./companySetup.service");
jest.mock("./audit.service");

const db = require("../config/db");
const companyModuleRepository = require("../repositories/companyModule.repository");
const planRepository = require("../repositories/plan.repository");
const companySetupService = require("./companySetup.service");
const auditService = require("./audit.service");
const service = require("./companyModule.service");

const CTX = {
  companyId: 2, userId: 1, ip: "10.0.0.1", userAgent: "jest",
};

// A Startup company (Daily reports + Reports in its plan) that added Visit plans for itself.
function state(overrides = {}) {
  return {
    planCode: "STARTUP",
    planName: "Startup",
    planDescription: "Small teams",
    planPricePerUser: "149.00",
    planUserLimit: 50,
    planModules: ["DAILY_REPORTS", "REPORTS"],
    choices: { VISIT_PLANS: true, REPORTS: true },
    featureTerritory: false,
    featureTeamLevels: true,
    ...overrides,
  };
}

beforeEach(() => {
  jest.resetAllMocks();
  db.withTransaction.mockImplementation(async (work) => work({ query: db.query }));
  companyModuleRepository.loadState.mockResolvedValue(state());
});

describe("companyModule.getCompanyModules", () => {
  it("lists every module with its plan and on/off state", async () => {
    // Act
    const view = await service.getCompanyModules(2);

    // Assert
    expect(view.plan).toEqual({
      code: "STARTUP",
      name: "Startup",
      description: "Small teams",
      pricePerUser: 149,
      userLimit: 50,
      modules: ["DAILY_REPORTS", "REPORTS"],
    });
    const byKey = Object.fromEntries(view.modules.map((m) => [m.key, m]));
    expect(byKey.PEOPLE).toMatchObject({ core: true, enabled: true, inPlan: true });
    expect(byKey.VISIT_PLANS).toMatchObject({ enabled: true, inPlan: false });
    expect(byKey.DAILY_REPORTS).toMatchObject({ enabled: true, inPlan: true, comingSoon: false });
    expect(byKey.LEAVES).toMatchObject({ comingSoon: true });
    expect(byKey.EXCEL_IMPORT).toMatchObject({ enabled: false, inPlan: false });
    expect(byKey.TERRITORY).toMatchObject({ enabled: false });
    expect(byKey.TEAM_LEVELS).toMatchObject({ enabled: true, inPlan: false });
  });

  it("answers 404 for a company that does not exist", async () => {
    // Arrange
    companyModuleRepository.loadState.mockResolvedValue(null);

    // Act
    const error = await service.getCompanyModules(99).catch((err) => err);

    // Assert
    expect(error).toMatchObject({ status: 404, message: "Company not found." });
  });
});

describe("companyModule.enabledKeys and isEnabled", () => {
  it("returns the core modules plus every optional module that is on", async () => {
    // Act
    const keys = await service.enabledKeys(2);

    // Assert
    expect(keys).toEqual([
      "PEOPLE", "CLIENTS", "VISITS", "VISIT_PLANS", "DAILY_REPORTS", "REPORTS", "TEAM_LEVELS",
    ]);
  });

  it.each([
    ["VISITS", true],
    ["REPORTS", true],
    ["EXCEL_IMPORT", false],
    ["TERRITORY", false],
    ["NOPE", false],
  ])("isEnabled(%s) is %s", async (key, expected) => {
    // Act / Assert
    expect(await service.isEnabled(2, key)).toBe(expected);
  });

  it("is off for a company that does not exist", async () => {
    // Arrange
    companyModuleRepository.loadState.mockResolvedValue(null);

    // Act / Assert
    expect(await service.isEnabled(99, "REPORTS")).toBe(false);
  });
});

describe("companyModule.saveModules", () => {
  it("saves stored modules as rows and Territory through the company features", async () => {
    // Act
    await service.saveModules(CTX, { EXCEL_IMPORT: true, TERRITORY: true, TEAM_LEVELS: true });

    // Assert
    expect(companyModuleRepository.saveChoices)
      .toHaveBeenCalledWith(2, { EXCEL_IMPORT: true }, 1, expect.anything());
    // Team levels was already on, so only Territory changes; it was off before.
    expect(companySetupService.writeFeatures)
      .toHaveBeenCalledWith(CTX, { territory: true }, false, expect.anything());
  });

  it("writes one audit entry with the modules before and after", async () => {
    // Arrange
    companyModuleRepository.loadState
      .mockResolvedValueOnce(state())
      .mockResolvedValueOnce(state({ choices: { VISIT_PLANS: false, REPORTS: true } }))
      .mockResolvedValue(state());

    // Act
    await service.saveModules(CTX, { VISIT_PLANS: false });

    // Assert
    expect(auditService.log).toHaveBeenCalledTimes(1);
    const entry = auditService.log.mock.calls[0][0];
    expect(entry).toMatchObject({
      eventType: "COMPANY_MODULES_CHANGED", entityType: "CompanyModules", companyId: 2,
    });
    expect(entry.oldValue.VISIT_PLANS).toBe(true);
    expect(entry.newValue.VISIT_PLANS).toBe(false);
  });

  it.each(["PEOPLE", "NOPE"])("refuses to switch %s", async (key) => {
    // Act
    const error = await service.saveModules(CTX, { [key]: false }).catch((err) => err);

    // Assert
    expect(error).toMatchObject({ status: 400, message: `${key} cannot be switched on or off.` });
    expect(companyModuleRepository.saveChoices).not.toHaveBeenCalled();
  });
});

describe("companyModule.resetToPlan", () => {
  it("puts every optional module back to the plan", async () => {
    // Act
    await service.resetToPlan(CTX);

    // Assert
    expect(companyModuleRepository.saveChoices).toHaveBeenCalledWith(2, {
      VISIT_PLANS: false,
      DAILY_REPORTS: true,
      TOUR_PROGRAMS: false,
      ATTENDANCE: false,
      LEAVES: false,
      EXPENSES: false,
      REPORTS: true,
      EXCEL_IMPORT: false,
    }, 1, expect.anything());
    expect(companySetupService.writeFeatures)
      .toHaveBeenCalledWith(CTX, { teamLevels: false }, false, expect.anything());
    expect(auditService.log.mock.calls[0][0].eventType).toBe("COMPANY_MODULES_RESET");
  });
});

describe("companyModule.changePlan", () => {
  it("moves the company and gives it the new plan's modules", async () => {
    // Arrange
    planRepository.findByCode.mockResolvedValue({
      code: "ENTERPRISE", modules: ["REPORTS", "TERRITORY", "TEAM_LEVELS", "EXCEL_IMPORT"],
    });

    // Act
    await service.changePlan(CTX, "ENTERPRISE");

    // Assert
    expect(companyModuleRepository.setPlan)
      .toHaveBeenCalledWith(2, "ENTERPRISE", 1, expect.anything());
    expect(companyModuleRepository.saveChoices.mock.calls[0][1])
      .toMatchObject({ EXCEL_IMPORT: true, VISIT_PLANS: false, REPORTS: true });
    expect(companySetupService.writeFeatures)
      .toHaveBeenCalledWith(CTX, { territory: true }, false, expect.anything());
    const entry = auditService.log.mock.calls[0][0];
    expect(entry.eventType).toBe("COMPANY_PLAN_CHANGED");
    expect(entry.oldValue.plan).toBe("STARTUP");
    expect(entry.newValue.plan).toBe("ENTERPRISE");
  });

  it("refuses an unknown plan and changes nothing", async () => {
    // Arrange
    planRepository.findByCode.mockResolvedValue(null);

    // Act
    const error = await service.changePlan(CTX, "GOLD").catch((err) => err);

    // Assert
    expect(error).toMatchObject({ status: 400, message: "Unknown plan." });
    expect(companyModuleRepository.setPlan).not.toHaveBeenCalled();
  });
});

describe("companyModule.startFromPlan", () => {
  it("copies the plan into the company and limits Territory / Team levels to it", async () => {
    // Arrange
    planRepository.findByCode.mockResolvedValue({ code: "STARTUP", modules: ["REPORTS"] });

    // Act
    const limits = await service.startFromPlan(CTX, "STARTUP");

    // Assert
    expect(limits).toEqual({ territory: false, teamLevels: false });
    expect(companyModuleRepository.saveChoices.mock.calls[0][1])
      .toMatchObject({ REPORTS: true, VISIT_PLANS: false, EXCEL_IMPORT: false });
    expect(auditService.log).not.toHaveBeenCalled();
  });

  it("leaves Territory to the industry template when the plan includes it", async () => {
    // Arrange
    planRepository.findByCode.mockResolvedValue({
      code: "ENTERPRISE", modules: ["TERRITORY", "TEAM_LEVELS"],
    });

    // Act / Assert
    expect(await service.startFromPlan(CTX, "ENTERPRISE")).toEqual({});
  });
});

describe("companyModule.enabledByCompany", () => {
  it("lists every company's switched-on optional modules", async () => {
    // Arrange
    companyModuleRepository.loadAllStates.mockResolvedValue([
      { ...state(), companyId: 2 },
      { ...state({ choices: {}, planModules: [], featureTeamLevels: false }), companyId: 3 },
    ]);

    // Act
    const map = await service.enabledByCompany();

    // Assert
    expect(map.get(2)).toEqual(["VISIT_PLANS", "DAILY_REPORTS", "REPORTS", "TEAM_LEVELS"]);
    expect(map.get(3)).toEqual([]);
  });
});
