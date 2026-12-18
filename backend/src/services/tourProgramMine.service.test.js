/* eslint-disable @stylistic/max-len -- readable one-line fixtures */
jest.mock("../repositories/tourProgram.repository");
jest.mock("../repositories/tourPlanData.repository");
jest.mock("../repositories/tourProgramExtras.repository");
jest.mock("../repositories/tourChangeRequest.repository");
jest.mock("./tourContext", () => ({ ...jest.requireActual("./tourContext"), tourContext: jest.fn() }));
jest.mock("./tourProgramLoad");
jest.mock("./tourChangeDto");

const tourProgramRepository = require("../repositories/tourProgram.repository");
const tourPlanData = require("../repositories/tourPlanData.repository");
const extras = require("../repositories/tourProgramExtras.repository");
const changeRepository = require("../repositories/tourChangeRequest.repository");
const { tourContext } = require("./tourContext");
const { loadOne } = require("./tourProgramLoad");
const { toChangeRequests } = require("./tourChangeDto");
const mine = require("./tourProgramMine.service");
const { USERS } = require("../../test/helpers/apiHarness");

const CTX = {
  companyId: 2,
  today: "2026-12-18",
  rules: { sendByDay: 25 },
  dayTypes: [{ id: 1, shownToReps: true }, { id: 2, shownToReps: false }],
};

beforeEach(() => {
  tourContext.mockResolvedValue(CTX);
  tourPlanData.people.mockResolvedValue([{ id: 30 }]);
  tourPlanData.managerChain.mockResolvedValue([{ id: 20 }]);
  loadOne.mockResolvedValue({ id: 5, status: "DRAFT" });
  changeRepository.list.mockResolvedValue([{ id: 4 }]);
  toChangeRequests.mockResolvedValue([{ id: 4 }]);
  extras.eventsFor.mockResolvedValue([{ event: "CREATED", created_at: null, by_json: null }]);
});

describe("tourProgramMine.getMine", () => {
  it("returns the planner's month (next month by default) with what the page needs", async () => {
    // Act
    const result = await mine.getMine(USERS.employee);

    // Assert
    expect(loadOne).toHaveBeenCalledWith(CTX, "2027-01", { id: 30 }, { id: 30, isOwner: true, mayReview: false });
    expect(result).toEqual({
      program: { id: 5, status: "DRAFT" },
      rules: CTX.rules,
      dayTypes: [{ id: 1, shownToReps: true }],
      jointOptions: [{ id: 20 }],
      changeRequests: [{ id: 4 }],
      history: [{
        event: "CREATED", at: null, by: null, note: null, date: null,
      }],
    });
    expect(extras.eventsFor).toHaveBeenCalledWith(2, 30, "2027-01-01");
  });

  it("has no change requests before a plan exists and refuses people who do not plan", async () => {
    // Arrange
    loadOne.mockResolvedValue({ id: null, status: "NOT_STARTED" });

    // Act
    const result = await mine.getMine(USERS.employee, { month: "2027-02" });
    tourPlanData.people.mockResolvedValueOnce([]);
    const admin = await mine.getMine(USERS.admin).catch((e) => e);
    const superAdmin = await mine.getMine(USERS.superAdmin).catch((e) => e);

    // Assert
    expect(result.changeRequests).toEqual([]);
    expect(changeRepository.list).not.toHaveBeenCalled();
    expect(admin.errorCode).toBe("FORBIDDEN");
    expect(superAdmin.errorCode).toBe("COMPANY_REQUIRED");
  });
});

describe("tourProgramMine.clientsMine", () => {
  it("lists my clients with planned dates and my areas with what is left to plan", async () => {
    // Arrange
    tourProgramRepository.findForMonth.mockResolvedValue([{ id: 5 }]);
    tourProgramRepository.findDays.mockResolvedValue([
      { work_date: "2027-01-06", account_ids: [1] }, { work_date: "2027-01-05", account_ids: [1, 2] },
    ]);
    tourPlanData.clientsFor.mockResolvedValue([
      {
        id: 1, name: "Alpha", needed: 2, assigned: true, area_id: 7, type_code: "SHOP", category_color: "teal",
      },
      {
        id: 2, name: "Beta", needed: 2, assigned: true, area_id: 8,
      },
      {
        id: 3, name: "Gamma", needed: null, assigned: true, area_id: 8,
      },
      {
        id: 4, name: "Delta", needed: 1, assigned: true,
      },
      {
        id: 5, name: "Gone", needed: null, assigned: false, area_id: 7,
      },
    ]);
    tourPlanData.areaCentres.mockResolvedValue([{
      id: 8, name: "Lake", latitude: 1, longitude: 2,
    }, {
      id: 7, name: "Hill", latitude: null, longitude: null,
    }]);

    // Act
    const result = await mine.clientsMine(USERS.employee, { month: "2027-01" });

    // Assert
    expect(result.areas).toEqual([
      {
        id: 7, name: "Hill", clients: 1, toPlan: 0, latitude: null, longitude: null,
      },
      {
        id: 8, name: "Lake", clients: 2, toPlan: 1, latitude: 1, longitude: 2,
      },
    ]);
    expect(result.clients.map((c) => c.id)).toEqual([1, 2, 3, 4]);
    expect(result.clients[0]).toMatchObject({
      typeCode: "SHOP", categoryColor: "teal", needed: 2, plannedDates: ["2027-01-05", "2027-01-06"],
    });
    expect(result.clients[3].plannedDates).toEqual([]);
  });

  it("names an area without a centre row with an empty name", async () => {
    // Arrange
    tourProgramRepository.findForMonth.mockResolvedValue([]);
    tourProgramRepository.findDays.mockResolvedValue([]);
    tourPlanData.clientsFor.mockResolvedValue([{
      id: 1, name: "A", needed: 1, assigned: true, area_id: 9,
    }]);
    tourPlanData.areaCentres.mockResolvedValue([]);

    // Act
    const result = await mine.clientsMine(USERS.employee);

    // Assert
    expect(result.month).toBe("2027-01");
    expect(result.areas).toEqual([{
      id: 9, name: "", clients: 1, toPlan: 1, latitude: null, longitude: null,
    }]);
  });
});
