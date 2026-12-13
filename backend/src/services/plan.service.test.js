jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/plan.repository");
jest.mock("./audit.service");

const db = require("../config/db");
const planRepository = require("../repositories/plan.repository");
const auditService = require("./audit.service");
const service = require("./plan.service");

const CTX = { userId: 1, ip: "10.0.0.1", userAgent: "jest" };
const ROW = {
  id: 4,
  code: "GROWTH",
  name: "Growth",
  description: null,
  pricePerUser: "199.00",
  currency: "INR",
  userLimit: 100,
  isActive: true,
  modules: ["VISIT_PLANS", "REPORTS"],
};
const BODY = {
  name: "Growth", pricePerUser: 199, userLimit: 100, modules: ["REPORTS"],
};

beforeEach(() => {
  jest.resetAllMocks();
  db.withTransaction.mockImplementation(async (work) => work({ query: db.query }));
  planRepository.codeInUse.mockResolvedValue(false);
  planRepository.insert.mockResolvedValue(4);
  planRepository.findById.mockResolvedValue(ROW);
});

describe("plan.list", () => {
  it("returns plans with numbers, modules in menu order and company counts", async () => {
    // Arrange
    planRepository.list.mockResolvedValue([{ ...ROW, companyCount: 3 }]);

    // Act
    const [plan] = await service.list();

    // Assert
    expect(plan).toEqual({
      id: 4,
      code: "GROWTH",
      name: "Growth",
      description: null,
      pricePerUser: 199,
      currency: "INR",
      userLimit: 100,
      isActive: true,
      modules: ["VISIT_PLANS", "REPORTS"],
      companyCount: 3,
    });
  });
});

describe("plan.create", () => {
  it("makes a code from the name, saves the modules and logs it", async () => {
    // Act
    await service.create(CTX, { ...BODY, name: " Growth Plus " });

    // Assert
    expect(planRepository.insert).toHaveBeenCalledWith(
      {
        code: "GROWTH_PLUS",
        name: "Growth Plus",
        description: null,
        pricePerUser: 199,
        userLimit: 100,
      },
      1,
      expect.anything(),
    );
    expect(planRepository.replaceModules)
      .toHaveBeenCalledWith(4, ["REPORTS"], 1, expect.anything());
    expect(auditService.log.mock.calls[0][0]).toMatchObject({
      eventType: "PLAN_CREATED", entityType: "Plan", entityId: 4,
    });
  });

  it("adds a number when the code is taken", async () => {
    // Arrange
    planRepository.codeInUse.mockResolvedValueOnce(true).mockResolvedValueOnce(true);

    // Act
    await service.create(CTX, BODY);

    // Assert
    expect(planRepository.insert.mock.calls[0][0].code).toBe("GROWTH_3");
  });

  it("refuses an unknown or core module", async () => {
    // Act
    const error = await service.create(CTX, { ...BODY, modules: ["PEOPLE"] }).catch((e) => e);

    // Assert
    expect(error).toMatchObject({ status: 400, message: "Unknown module PEOPLE." });
    expect(planRepository.insert).not.toHaveBeenCalled();
  });

  it("answers 409 when another plan has the name", async () => {
    // Arrange
    planRepository.insert.mockRejectedValue(Object.assign(new Error("dup"), { code: "23505" }));

    // Act
    const error = await service.create(CTX, BODY).catch((e) => e);

    // Assert
    expect(error).toMatchObject({ status: 409, message: "Another plan already has this name." });
  });
});

describe("plan.update", () => {
  it("saves the fields and modules and logs before and after", async () => {
    // Act
    const plan = await service.update(CTX, 4, { ...BODY, isActive: false });

    // Assert
    expect(planRepository.update).toHaveBeenCalledWith(4, {
      name: "Growth", description: null, pricePerUser: 199, userLimit: 100, isActive: false,
    }, 1, expect.anything());
    expect(planRepository.replaceModules)
      .toHaveBeenCalledWith(4, ["REPORTS"], 1, expect.anything());
    expect(plan.code).toBe("GROWTH");
    expect(auditService.log.mock.calls[0][0].eventType).toBe("PLAN_UPDATED");
  });

  it("keeps the plan active when isActive is not sent", async () => {
    // Act
    await service.update(CTX, 4, BODY);

    // Assert
    expect(planRepository.update.mock.calls[0][1].isActive).toBe(true);
  });

  it("answers 404 for a plan that does not exist", async () => {
    // Arrange
    planRepository.findById.mockResolvedValue(null);

    // Act
    const error = await service.update(CTX, 9, BODY).catch((e) => e);

    // Assert
    expect(error).toMatchObject({ status: 404, message: "Plan not found." });
  });
});
