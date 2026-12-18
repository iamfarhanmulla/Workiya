/* eslint-disable @stylistic/max-len -- readable one-line fixtures */
jest.mock("../repositories/tourProgram.repository");
jest.mock("../repositories/tourPlanData.repository");
jest.mock("../repositories/tourProgramExtras.repository");

const tourProgramRepository = require("../repositories/tourProgram.repository");
const tourPlanData = require("../repositories/tourPlanData.repository");
const extras = require("../repositories/tourProgramExtras.repository");
const { loadPrograms, loadOne } = require("./tourProgramLoad");
const { DEFAULT_TOUR_RULES } = require("../constants/tourRules");

const CTX = {
  companyId: 2, today: "2027-01-04", weekOff: [0], rules: { ...DEFAULT_TOUR_RULES, topCategoryIds: [] },
};
const DAY = {
  id: 11, tour_program_id: 5, work_date: "2027-01-05", day_type_id: 1, dt_name: "Field work", dt_counts_as: "PRESENT", dt_visits_expected: true, account_ids: [1], areas: [{ id: 7, name: "Hill" }], done: 0,
};
const manager = { id: 20, person: { id: 20 }, role_code: "MANAGER" };
const employee = { id: 30, person: { id: 30 }, role_code: "EMPLOYEE" };

beforeEach(() => {
  tourProgramRepository.findForMonth.mockResolvedValue([{ id: 5, user_id: 30, status: "DRAFT" }]);
  tourProgramRepository.findDays.mockResolvedValue([DAY]);
  tourProgramRepository.monthStats.mockResolvedValue([{ user_id: 30, visits: 9 }]);
  tourPlanData.clientsFor.mockResolvedValue([{
    user_id: 30, id: 1, name: "Alpha", needed: 2, assigned: true, area_id: 8,
  }]);
  tourPlanData.areaCentres.mockResolvedValue([{ id: 7, latitude: 1, longitude: 2 }]);
  extras.commentsFor.mockResolvedValue([]);
  extras.pendingChangesFor.mockResolvedValue([{
    id: 4, tour_program_id: 5, work_date: "2027-01-05", status: "PENDING",
  }]);
  extras.teamJointFor.mockResolvedValue([{ work_date: "2027-01-06", person: { id: 30 } }]);
});

describe("tourProgramLoad", () => {
  it("builds each person's plan from a few set-based reads", async () => {
    // Act
    const map = await loadPrograms(CTX, "2027-01", [employee, manager], (p) => ({ id: p.id, isOwner: true }));

    // Assert
    expect(tourPlanData.areaCentres).toHaveBeenCalledWith(2, [7, 8]);
    expect(tourProgramRepository.monthStats).toHaveBeenCalledWith(2, "2026-12-01", [30, 20]);
    expect(map.get(30)).toMatchObject({ id: 5, status: "DRAFT", totals: { lastMonthVisits: 9, plannedVisits: 1 } });
    expect(map.get(30).days.find((d) => d.date === "2027-01-05").changeRequest).toEqual({ id: 4, status: "PENDING" });
    expect(map.get(20)).toMatchObject({ id: null, status: "NOT_STARTED", totals: { lastMonthVisits: null } });
    expect(extras.teamJointFor).not.toHaveBeenCalled();
  });

  it("adds the team's joint working on a manager's own plan only", async () => {
    // Act
    const own = await loadOne(CTX, "2027-01", manager, { id: 20, isOwner: true });
    await loadOne(CTX, "2027-01", employee, { id: 30, isOwner: true });
    await loadOne({ ...CTX, rules: { ...CTX.rules, jointOnManagerPlan: false } }, "2027-01", manager, { id: 20, isOwner: true });

    // Assert
    expect(own.days.find((d) => d.date === "2027-01-06").teamJoint).toEqual([{ id: 30 }]);
    expect(extras.teamJointFor).toHaveBeenCalledTimes(1);
  });
});
