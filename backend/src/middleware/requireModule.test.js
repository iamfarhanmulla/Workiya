jest.mock("../services/companyModule.service");

const companyModuleService = require("../services/companyModule.service");
const { requireModule } = require("./requireModule");

function response() {
  const res = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
}

async function run(user, enabled) {
  companyModuleService.isEnabled.mockResolvedValue(enabled);
  const res = response();
  const next = jest.fn();
  await requireModule("REPORTS")({ user }, res, next);
  return { res, next };
}

describe("requireModule", () => {
  beforeEach(() => jest.resetAllMocks());

  it("lets the request through when the company has the module", async () => {
    // Act
    const { res, next } = await run({ roleCode: "MANAGER", companyId: 2 }, true);

    // Assert
    expect(next).toHaveBeenCalledWith();
    expect(res.status).not.toHaveBeenCalled();
    expect(companyModuleService.isEnabled).toHaveBeenCalledWith(2, "REPORTS");
  });

  it("refuses with 403 MODULE_DISABLED and names the module", async () => {
    // Act
    const { res, next } = await run({ roleCode: "ADMIN", companyId: 2 }, false);

    // Assert
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: false,
      errorCode: "MODULE_DISABLED",
      message: "Reports is not switched on for your company. Ask WorKiya to add it to your plan.",
    }));
  });

  it("never refuses the SUPER_ADMIN and does not look the company up", async () => {
    // Act
    const { next } = await run({ roleCode: "SUPER_ADMIN", companyId: null }, false);

    // Assert
    expect(next).toHaveBeenCalledWith();
    expect(companyModuleService.isEnabled).not.toHaveBeenCalled();
  });

  it("carries the module key for the API docs", () => {
    // Act / Assert
    expect(requireModule("TERRITORY").module).toBe("TERRITORY");
  });

  it("fails at start-up for a module that does not exist", () => {
    // Act / Assert
    expect(() => requireModule("NOPE")).toThrow("Unknown module NOPE");
  });
});
