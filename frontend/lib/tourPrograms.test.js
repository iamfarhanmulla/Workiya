import { api } from "@/lib/apiClient";
import {
  addDays, addTourComment, autoFillMonth, cancelTourChange, clearTourDay, copyLastMonth,
  currentMonth, dayTone, deleteTourComment, firstName, fmtDayList, fmtLongDate, fmtShortDate,
  fmtWeekday, getMyTourClients, getMyTourProgram, getTourProgram, inMonth, monthLabel,
  monthShort, monthWeeks, REASON_TEXT, requestTourChange, reviewTourProgram, saveTourDay,
  sendTourProgram, shiftMonth, tourWords, warningMeta, weekday, weekOfMonth,
  withdrawTourProgram,
} from "@/lib/tourPrograms";

jest.mock("@/lib/apiClient", () => ({
  api: {
    get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn(),
  },
}));

const ok = (data) => ({ data: { success: true, data } });

describe("tour program API calls", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    ["get", "post", "put", "delete"].forEach((m) => api[m].mockResolvedValue(ok({ a: 1 })));
  });

  it("reads the own program and clients, with or without a month", async () => {
    // Act
    const program = await getMyTourProgram("2027-01");
    await getMyTourProgram();
    await getMyTourClients("2027-01");

    // Assert
    expect(program).toEqual({ a: 1 });
    expect(api.get).toHaveBeenNthCalledWith(1, "/tour-programs/mine", {
      params: { month: "2027-01" },
    });
    expect(api.get).toHaveBeenNthCalledWith(2, "/tour-programs/mine", { params: {} });
    expect(api.get).toHaveBeenNthCalledWith(3, "/tour-programs/mine/clients", {
      params: { month: "2027-01" },
    });
  });

  it("saves and clears days and runs the month actions", async () => {
    // Act
    await saveTourDay("2027-01-28", { dayTypeId: 1 });
    await clearTourDay("2027-01-28");
    await copyLastMonth("2027-01");
    await autoFillMonth("2027-01");
    await sendTourProgram("2027-01");
    await withdrawTourProgram("2027-01");

    // Assert
    expect(api.put).toHaveBeenCalledWith("/tour-programs/mine/days/2027-01-28", { dayTypeId: 1 });
    expect(api.delete).toHaveBeenCalledWith("/tour-programs/mine/days/2027-01-28");
    expect(api.post.mock.calls).toEqual([
      ["/tour-programs/mine/copy-last", { month: "2027-01" }],
      ["/tour-programs/mine/auto-fill", { month: "2027-01" }],
      ["/tour-programs/mine/send", { month: "2027-01" }],
      ["/tour-programs/mine/withdraw", { month: "2027-01" }],
    ]);
  });

  it("asks for and cancels a change", async () => {
    // Act
    await requestTourChange({ month: "2027-01", date: "2027-01-13" });
    await cancelTourChange(5);

    // Assert
    expect(api.post).toHaveBeenCalledWith("/tour-programs/mine/change-requests", {
      month: "2027-01", date: "2027-01-13",
    });
    expect(api.delete).toHaveBeenCalledWith("/tour-programs/change-requests/5");
  });

  it("names the company on review calls only for a Super Admin", async () => {
    // Act
    await getTourProgram(7);
    await getTourProgram(7, 3);
    await reviewTourProgram(7, { decision: "APPROVE" });
    await reviewTourProgram(7, { decision: "APPROVE" }, 3);
    await addTourComment(7, { date: "2027-01-12", body: "Hi" }, 3);
    await deleteTourComment(9);
    await deleteTourComment(9, 3);

    // Assert
    expect(api.get.mock.calls).toEqual([
      ["/tour-programs/7", { params: {} }],
      ["/tour-programs/7", { params: { companyId: 3 } }],
    ]);
    expect(api.post.mock.calls).toEqual([
      ["/tour-programs/7/review", { decision: "APPROVE" }],
      ["/tour-programs/7/review", { decision: "APPROVE", companyId: 3 }],
      ["/tour-programs/7/comments", { date: "2027-01-12", body: "Hi", companyId: 3 }],
    ]);
    expect(api.delete.mock.calls).toEqual([
      ["/tour-programs/comments/9", { params: {} }],
      ["/tour-programs/comments/9", { params: { companyId: 3 } }],
    ]);
  });
});

describe("tour program meta", () => {
  it("falls back to the default words while terminology is missing", () => {
    // Act
    const fallback = tourWords((key) => key);
    const pharma = tourWords((key) => ({ "tourProgram.singular": "Tour program" }[key]));

    // Assert
    expect(fallback).toEqual({ singular: "Monthly plan", plural: "Monthly plans" });
    expect(pharma).toEqual({ singular: "Tour program", plural: "Monthly plans" });
  });

  it("colours built-in and custom day types", () => {
    // Act
    const tones = [
      dayTone(null),
      dayTone({ code: "TRAINING" }),
      dayTone({ code: null, visitsExpected: true }),
      dayTone({ code: null, countsAs: "LEAVE" }),
      dayTone({ code: null, countsAs: "HOLIDAY" }),
      dayTone({ code: null, countsAs: "PRESENT" }),
    ];

    // Assert
    expect(tones).toEqual(["empty", "training", "field", "leave", "holiday", "office"]);
  });

  it("knows warnings and reasons, and survives unknown codes", () => {
    // Act
    const known = warningMeta("AREAS_FAR");
    const unknown = warningMeta("NEW_CODE");

    // Assert
    expect(known.icon).toBe("route");
    expect(unknown).toEqual({ icon: "flag", label: "NEW_CODE" });
    expect(REASON_TEXT.MEETING).toBe("Meeting or training called");
  });
});

describe("tour program dates", () => {
  it("formats dates and months", () => {
    // Act
    const values = [
      fmtLongDate("2027-01-28"), fmtShortDate("2027-01-28"), fmtWeekday("2027-01-01"),
      fmtLongDate(null), fmtShortDate(""), monthLabel("2027-01"), monthLabel("2027-01", true),
      monthLabel(""), monthShort("2026-12"), monthShort(null),
    ];

    // Assert
    expect(values).toEqual([
      "Thu 28 Jan 2027", "Thu 28 Jan", "Fri", "—", "—", "January 2027", "January", "", "Dec", "",
    ]);
  });

  it("lists days of one month or several", () => {
    // Act
    const one = fmtDayList(["2027-01-21", "2027-01-11"]);
    const two = fmtDayList(["2027-02-02", "2027-01-30"]);

    // Assert
    expect(one).toBe("11, 21 Jan");
    expect(two).toBe("30 Jan, 2 Feb");
    expect(fmtDayList()).toBe("");
  });

  it("moves days and months across year ends", () => {
    // Act
    const values = [
      addDays("2026-12-31", 1), addDays("2027-01-01", -1), shiftMonth("2026-12", 1),
      shiftMonth("2027-01", -2), currentMonth(new Date(2026, 11, 17)), weekday("2027-01-03"),
    ];

    // Assert
    expect(values).toEqual(["2027-01-01", "2026-12-31", "2027-01", "2026-11", "2026-12", 0]);
  });

  it("builds Monday-to-Sunday rows for a month", () => {
    // Act
    const weeks = monthWeeks("2027-01");

    // Assert
    expect(weeks).toHaveLength(5);
    expect(weeks[0][0]).toBe("2026-12-28");
    expect(weeks[0][4]).toBe("2027-01-01");
    expect(weeks[4][6]).toBe("2027-01-31");
    expect(inMonth("2026-12-28", "2027-01")).toBe(false);
    expect(monthWeeks("2027-02")).toHaveLength(4);
  });

  it("counts the week of the month and first names", () => {
    // Act
    const weeks = [weekOfMonth("2027-01-07"), weekOfMonth("2027-01-08"), weekOfMonth("2027-01-29")];

    // Assert
    expect(weeks).toEqual([1, 2, 5]);
    expect(firstName("Sanjay Patil")).toBe("Sanjay");
    expect(firstName()).toBe("");
  });
});
