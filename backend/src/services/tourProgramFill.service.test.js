/* eslint-disable @stylistic/max-len -- readable one-line fixtures */
jest.mock("../config/db", () => jest.requireActual("../../test/helpers/mockDb").mockDb());
jest.mock("../repositories/tourPlanData.repository");
jest.mock("../repositories/tourProgram.repository");
jest.mock("./tourProgramMine.service");
jest.mock("./tourProgramDays.service", () => ({
  ...jest.requireActual("./tourProgramDays.service"), writeDay: jest.fn(), openProgram: jest.fn(),
}));
jest.mock("./tourDayInput", () => ({ ...jest.requireActual("./tourDayInput"), ownClientIds: jest.fn() }));
jest.mock("./tourProgramApply");
jest.mock("./tourAudit");

const tourPlanData = require("../repositories/tourPlanData.repository");
const tourProgramRepository = require("../repositories/tourProgram.repository");
const mine = require("./tourProgramMine.service");
const days = require("./tourProgramDays.service");
const dayInput = require("./tourDayInput");
const apply = require("./tourProgramApply");
const tourAudit = require("./tourAudit");
const fill = require("./tourProgramFill.service");
const { DEFAULT_TOUR_RULES } = require("../constants/tourRules");
const { USERS } = require("../../test/helpers/apiHarness");

const CONTEXT = { user: USERS.employee, ip: "1.1.1.1", userAgent: "ua" };
const FIELD = {
  id: 1, code: "FIELD", name: "Field work", visitsExpected: true, shownToReps: true,
};
const MEETING = {
  id: 2, code: "MEETING", name: "Meeting", visitsExpected: false, shownToReps: true,
};
const CTX = {
  companyId: 2, today: "2027-01-05", weekOff: [0], rules: { ...DEFAULT_TOUR_RULES, topCategoryIds: [] }, dayTypes: [FIELD, MEETING],
};
const pd = (date, extra = {}) => ({
  date, weekOff: false, planned: false, dayType: null, areas: [], clients: [], joint: null, note: null, ...extra,
});
// January 2027: the 4th and 11th are Mondays, the 10th a Sunday.
const CURRENT = {
  id: 5,
  status: "DRAFT",
  totals: { workingDays: 26 },
  days: [
    pd("2027-01-04"),
    pd("2027-01-05", { planned: true, clients: [{ id: 1 }] }),
    pd("2027-01-06"),
    pd("2027-01-07"),
    pd("2027-01-10", { weekOff: true }),
    pd("2027-01-11"),
  ],
};
// December 2026: the 7th and 14th are Mondays, the 2nd a Wednesday.
const LAST = {
  month: "2026-12",
  days: [
    pd("2026-12-02", {
      planned: true, dayType: FIELD, areas: [{ id: 7 }, { id: 99 }], clients: [{ id: 1 }, { id: 3 }], joint: { id: 20 }, note: "Hill",
    }),
    pd("2026-12-03", { planned: true, dayType: { id: 9 } }),
    pd("2026-12-14", { planned: true, dayType: MEETING, joint: { id: 77 } }),
  ],
};

beforeEach(() => {
  mine.plannerContext.mockResolvedValue({ ctx: CTX, person: { id: 30 } });
  mine.ownProgram.mockImplementation(async (c, p, u, month) => (month === "2026-12" ? LAST : CURRENT));
  days.openProgram.mockResolvedValue({
    id: 5, user_id: 30, status: "DRAFT", month: "2027-01",
  });
  days.writeDay.mockResolvedValueOnce(21).mockResolvedValueOnce(22).mockResolvedValue(23);
  tourProgramRepository.lockDay.mockResolvedValue(null);
  dayInput.ownClientIds.mockResolvedValue(new Set([1, 2]));
  tourPlanData.managerChain.mockResolvedValue([{ id: 20 }]);
  tourPlanData.validAreaIds.mockResolvedValue([7]);
  tourPlanData.clientsFor.mockResolvedValue([
    {
      id: 1, name: "Alpha", needed: 2, assigned: true, area_id: 7,
    },
    {
      id: 2, name: "Beta", needed: 1, assigned: true, area_id: 7,
    },
    {
      id: 3, name: "Gone", needed: null, assigned: false,
    },
  ]);
  tourPlanData.areaCentres.mockResolvedValue([{ id: 7, latitude: 1, longitude: 2 }]);
  apply.activityTypeFor.mockResolvedValue(1);
});

describe("tourProgramFill.copyLast", () => {
  it("copies the same weekday of the same week into empty future working days, keeping what is still valid", async () => {
    // Act
    const result = await fill.copyLast(CONTEXT, { month: "2027-01" });

    // Assert
    const written = days.writeDay.mock.calls.map((c) => c[2]);
    expect(written).toEqual([
      {
        programId: 5,
        date: "2027-01-06",
        input: {
          dayTypeId: 1, areaIds: [7], accountIds: [1], jointUserId: 20, note: "Hill",
        },
      },
      {
        programId: 5,
        date: "2027-01-11",
        input: {
          dayTypeId: 2, areaIds: [], accountIds: [], jointUserId: null, note: null,
        },
      },
    ]);
    expect(result).toEqual({ program: CURRENT, filled: 2 });
    expect(tourAudit.addEvent).toHaveBeenCalledWith(expect.anything(), "COPIED", expect.objectContaining({ note: "2 days filled" }));
    expect(tourAudit.logTour).toHaveBeenCalledWith(CONTEXT, "TOUR_COPIED", expect.objectContaining({ after: { month: "2027-01", filled: 2 } }));
    expect(apply.syncDays).not.toHaveBeenCalled();
  });

  it("skips dates planned meanwhile and syncs visits on a freely changed approved plan", async () => {
    // Arrange
    mine.plannerContext.mockResolvedValue({ ctx: { ...CTX, rules: { ...CTX.rules, changeMode: "FREELY" } }, person: { id: 30 } });
    days.openProgram.mockResolvedValue({
      id: 5, user_id: 30, status: "APPROVED", month: "2027-01",
    });
    tourProgramRepository.lockDay.mockResolvedValueOnce({ id: 40 }).mockResolvedValue(null);

    // Act
    const result = await fill.copyLast(CONTEXT, { month: "2027-01" });

    // Assert
    expect(result.filled).toBe(1);
    expect(apply.syncDays).toHaveBeenCalledWith(expect.anything(), expect.anything(), { dayIds: [21], actorId: 30, activityTypeId: 1 });
  });

  it("refuses a closed month and a plan waiting for review", async () => {
    // Arrange
    mine.ownProgram.mockResolvedValue({ ...CURRENT, status: "SUBMITTED" });

    // Act
    const closed = await fill.copyLast(CONTEXT, { month: "2026-12" }).catch((e) => e);
    const waiting = await fill.copyLast(CONTEXT, { month: "2027-01" }).catch((e) => e);

    // Assert
    expect(closed.errorCode).toBe("TOUR_MONTH_CLOSED");
    expect(waiting.errorCode).toBe("TOUR_PROGRAM_LOCKED");
  });
});

describe("tourProgramFill.autoFillMonth", () => {
  it("fills empty future working days with the field day type from the auto-fill plan", async () => {
    // Act
    const result = await fill.autoFillMonth(CONTEXT, { month: "2027-01" });

    // Assert
    const written = days.writeDay.mock.calls.map((c) => c[2]);
    expect(written.map((w) => w.date)).toEqual(["2027-01-06"]);
    expect(written.every((w) => w.input.dayTypeId === 1)).toBe(true);
    expect(written.flatMap((w) => w.input.accountIds).sort()).toEqual([1, 2]);
    expect(result.filled).toBe(1);
    expect(tourAudit.logTour).toHaveBeenCalledWith(CONTEXT, "TOUR_AUTO_FILLED", expect.anything());
  });

  it("needs a day type with visits", async () => {
    // Arrange
    mine.plannerContext.mockResolvedValue({ ctx: { ...CTX, dayTypes: [MEETING] }, person: { id: 30 } });

    // Act
    const error = await fill.autoFillMonth(CONTEXT, { month: "2027-01" }).catch((e) => e);

    // Assert
    expect(error.message).toBe("Add a day type with visits in Settings first.");
  });

  it("lists the empty future working dates of a plan", () => {
    // Act / Assert
    expect(fill.emptyDates(CURRENT, "2027-01-05")).toEqual(["2027-01-06", "2027-01-07", "2027-01-11"]);
    expect(fill.emptyDates({ ...CURRENT, id: null }, "2027-01-12")).toEqual([]);
  });
});
