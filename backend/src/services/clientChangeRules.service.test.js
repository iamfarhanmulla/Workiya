jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("./audit.service");

const rulesRepository = require("../repositories/clientChangeRules.repository");
const auditService = require("./audit.service");
const service = require("./clientChangeRules.service");
const { DEFAULT_CLIENT_CHANGE_RULES } = require("../constants/clientChanges");

const CTX = {
  companyId: 2, userId: 10, ip: "1.1.1.1", userAgent: "ua",
};
const ROW = {
  enabled: false,
  allow_add: true,
  allow_edit: false,
  allow_remove: true,
  approver: "ADMINS",
  manager_changes_need_approval: true,
  duplicate_check: false,
  removal_reasons: ["Closed"],
};

describe("clientChangeRules.service", () => {
  it("uses the defaults when the company saved none", async () => {
    // Arrange
    rulesRepository.findRules.mockResolvedValue(null);

    // Act
    const rules = await service.rulesFor(2);

    // Assert
    expect(rules).toEqual({
      ...DEFAULT_CLIENT_CHANGE_RULES,
      removalReasons: [...DEFAULT_CLIENT_CHANGE_RULES.removalReasons],
    });
  });

  it("reads a stored row", () => {
    // Act
    const rules = service.toRules(ROW);

    // Assert
    expect(rules).toEqual({
      enabled: false,
      allowAdd: true,
      allowEdit: false,
      allowRemove: true,
      approver: "ADMINS",
      managerChangesNeedApproval: true,
      duplicateCheck: false,
      removalReasons: ["Closed"],
    });
  });

  it("saves cleaned reasons and audits before and after", async () => {
    // Arrange
    rulesRepository.findRules.mockResolvedValueOnce(null).mockResolvedValueOnce(ROW);

    // Act
    const saved = await service.saveRules(CTX, {
      ...DEFAULT_CLIENT_CHANGE_RULES, removalReasons: [" Closed ", "closed", "", "Other"],
    });

    // Assert
    expect(rulesRepository.saveRules).toHaveBeenCalledWith(
      expect.anything(),
      2,
      expect.objectContaining({ removalReasons: ["Closed", "Other"] }),
      10,
    );
    expect(saved.approver).toBe("ADMINS");
    expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "CLIENT_CHANGE_RULES_UPDATED", entityType: "CLIENT_CHANGE_RULES", entityId: 2,
    }));
  });

  it("refuses an empty list of reasons", async () => {
    // Act
    const error = await service.saveRules(CTX, {
      ...DEFAULT_CLIENT_CHANGE_RULES, removalReasons: [" "],
    }).catch((e) => e);

    // Assert
    expect(error.status).toBe(400);
    expect(rulesRepository.saveRules).not.toHaveBeenCalled();
  });

  it.each([["Duplicate", true], ["duplicate", true], ["Closed", false], [null, false]])(
    "knows whether %p is the duplicate reason",
    (reason, expected) => {
      // Act / Assert
      expect(service.isDuplicateReason(reason)).toBe(expected);
    },
  );
});
