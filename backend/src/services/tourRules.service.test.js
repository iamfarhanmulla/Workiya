jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/tourRules.repository");
jest.mock("./audit.service");

const tourRulesRepository = require("../repositories/tourRules.repository");
const auditService = require("./audit.service");
const { getSettings, saveSettings } = require("./tourRules.service");
const { DEFAULT_TOUR_RULES } = require("../constants/tourRules");

const CTX = {
  companyId: 2, userId: 10, ip: "1.1.1.1", userAgent: "ua",
};
const RULES = { ...DEFAULT_TOUR_RULES, topCategoryIds: [5, 5], activityTypeId: 1 };

beforeEach(() => {
  tourRulesRepository.findRules.mockResolvedValue(null);
  tourRulesRepository.listCategories.mockResolvedValue([{
    id: 5, name: "A", type_code: "SHOP", type_singular: "Shop", type_plural: "Shops",
  }]);
  tourRulesRepository.listActivityTypes.mockResolvedValue([{ id: 1, name: "Visit" }]);
});

describe("tourRules.service", () => {
  it("reads rules with categories and visit types", async () => {
    // Act
    const settings = await getSettings(2);

    // Assert
    expect(settings).toEqual({
      rules: { ...DEFAULT_TOUR_RULES, topCategoryIds: [] },
      categories: [{
        id: 5, name: "A", clientType: { code: "SHOP", singular: "Shop", plural: "Shops" },
      }],
      activityTypes: [{ id: 1, name: "Visit" }],
    });
  });

  it("saves checked rules and audits before and after", async () => {
    // Act
    await saveSettings(CTX, RULES);

    // Assert
    expect(tourRulesRepository.saveRules).toHaveBeenCalledWith(
      expect.anything(),
      2,
      expect.objectContaining({ topCategoryIds: [5], activityTypeId: 1 }),
      10,
    );
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "TOUR_RULES_UPDATED", entityType: "TOUR_PROGRAM_RULES", entityId: 2,
    }));
  });

  it("refuses inverted limits, foreign categories and unknown visit types", async () => {
    // Act
    const limits = await saveSettings(CTX, { ...RULES, minVisitsPerDay: 20, maxVisitsPerDay: 10 })
      .catch((e) => e);
    const category = await saveSettings(CTX, { ...RULES, topCategoryIds: [9] }).catch((e) => e);
    const type = await saveSettings(CTX, { ...RULES, activityTypeId: 9 }).catch((e) => e);

    // Assert
    expect([limits, category, type].map((e) => e.errorCode))
      .toEqual(["VALIDATION_FAILED", "VALIDATION_FAILED", "VALIDATION_FAILED"]);
    expect(tourRulesRepository.saveRules).not.toHaveBeenCalled();
  });
});
