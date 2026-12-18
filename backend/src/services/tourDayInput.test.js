/* eslint-disable @stylistic/max-len -- readable one-line fixtures */
jest.mock("../repositories/tourPlanData.repository");

const tourPlanData = require("../repositories/tourPlanData.repository");
const {
  checkMonth, checkDate, checkDayInput, ownClientIds,
} = require("./tourDayInput");

const CTX = {
  companyId: 2,
  today: "2027-01-04",
  weekOff: [0],
  dayTypes: [
    {
      id: 1, code: "FIELD", visitsExpected: true, shownToReps: true,
    },
    {
      id: 2, code: "MEETING", visitsExpected: false, shownToReps: true,
    },
    {
      id: 3, code: "HIDDEN", visitsExpected: false, shownToReps: false,
    },
  ],
};

beforeEach(() => {
  tourPlanData.validAreaIds.mockImplementation(async (c, ids) => ids.filter((id) => id < 100));
  tourPlanData.clientsFor.mockResolvedValue([
    { id: 1, assigned: true }, { id: 2, assigned: true }, { id: 3, assigned: false },
  ]);
  tourPlanData.managerChain.mockResolvedValue([{ id: 20 }]);
});

describe("tourDayInput", () => {
  it("allows this month and the next two, from today on, not on a week off", () => {
    // Act / Assert
    expect(() => checkMonth(CTX, "2027-03")).not.toThrow();
    expect(() => checkMonth(CTX, "2026-12")).toThrow(expect.objectContaining({ errorCode: "TOUR_MONTH_CLOSED" }));
    expect(() => checkMonth(CTX, "2027-04")).toThrow(expect.objectContaining({ errorCode: "VALIDATION_FAILED" }));
    expect(() => checkDate(CTX, "2027-01-04")).not.toThrow();
    expect(() => checkDate(CTX, "2027-01-03")).toThrow(expect.objectContaining({ errorCode: "TOUR_DAY_PAST" }));
    expect(() => checkDate(CTX, "2027-01-10")).toThrow(expect.objectContaining({ errorCode: "VALIDATION_FAILED" }));
    expect(() => checkDate({ ...CTX, weekOff: undefined }, "2027-01-10")).not.toThrow();
  });

  it("keeps areas and own clients for a field day, without duplicates", async () => {
    // Act
    const input = await checkDayInput(CTX, 30, {
      dayTypeId: 1, areaIds: [7, 7], accountIds: [2, 1, 2], jointUserId: 20, note: "  Early  ",
    });

    // Assert
    expect(input).toMatchObject({
      dayTypeId: 1, areaIds: [7], accountIds: [2, 1], jointUserId: 20, note: "Early",
    });
  });

  it("drops areas and clients for a day without visits", async () => {
    // Act
    const input = await checkDayInput(CTX, 30, {
      dayTypeId: 2, areaIds: [7], accountIds: [1], note: "  ",
    });

    // Assert
    expect(input).toMatchObject({
      areaIds: [], accountIds: [], jointUserId: null, note: null,
    });
    expect(tourPlanData.clientsFor).not.toHaveBeenCalled();
  });

  it("refuses hidden day types, foreign areas, other people's clients, too many clients and joint working outside the chain", async () => {
    // Act
    const hidden = await checkDayInput(CTX, 30, { dayTypeId: 3 }).catch((e) => e);
    const area = await checkDayInput(CTX, 30, { dayTypeId: 1, areaIds: [100] }).catch((e) => e);
    const client = await checkDayInput(CTX, 30, { dayTypeId: 1, accountIds: [3] }).catch((e) => e);
    const many = await checkDayInput(CTX, 30, {
      dayTypeId: 1, accountIds: Array.from({ length: 51 }, (_, i) => i + 1),
    }).catch((e) => e);
    const joint = await checkDayInput(CTX, 30, { dayTypeId: 2, jointUserId: 99 }).catch((e) => e);

    // Assert
    expect(hidden.message).toBe("Choose one of the company's day types.");
    expect(area.message).toBe("Choose areas of your company.");
    expect(client.errorCode).toBe("CROSS_COMPANY_REFERENCE");
    expect(many.message).toBe("Plan at most 50 clients a day.");
    expect(joint.message).toBe("Joint working is with someone you report to.");
    expect(await ownClientIds(2, 30)).toEqual(new Set([1, 2]));
  });
});
