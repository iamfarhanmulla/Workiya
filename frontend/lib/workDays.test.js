import { api } from "@/lib/apiClient";
import {
  approveDays, flagLabel, fmtDay, fmtKm, fmtMinutes, fmtTime, getAttendance, getToday, listDays,
  mapLink, monthKey, reviewDay, saveDayRules, travelIcon, unlockDay,
} from "./workDays";

jest.mock("@/lib/apiClient", () => ({
  api: {
    get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(),
  },
}));

const reply = (data) => ({ data: { data } });

describe("workDays API calls", () => {
  beforeEach(() => jest.clearAllMocks());

  it("unwraps today's day", async () => {
    // Arrange
    api.get.mockResolvedValue(reply({ day: null }));

    // Act
    const data = await getToday();

    // Assert
    expect(api.get).toHaveBeenCalledWith("/days/today");
    expect(data).toEqual({ day: null });
  });

  it("adds the picked company only when there is one", async () => {
    // Arrange
    api.get.mockResolvedValue(reply({ items: [] }));

    // Act
    await listDays({ tab: "TO_REVIEW" }, 4);
    await getAttendance({ month: "2026-12" });

    // Assert
    expect(api.get).toHaveBeenNthCalledWith(1, "/days", {
      params: { tab: "TO_REVIEW", companyId: 4 },
    });
    expect(api.get).toHaveBeenNthCalledWith(2, "/attendance", { params: { month: "2026-12" } });
  });

  it("posts ids for bulk approve and puts rules with the company", async () => {
    // Arrange
    api.post.mockResolvedValue(reply({ approved: [1] }));
    api.put.mockResolvedValue(reply({ rules: {} }));

    // Act
    const approved = await approveDays([1, 2]);
    await saveDayRules({ rules: {} }, 2);

    // Assert
    expect(api.post).toHaveBeenCalledWith("/days/approve", { ids: [1, 2] });
    expect(approved).toEqual({ approved: [1] });
    expect(api.put).toHaveBeenCalledWith("/day-rules", { rules: {} }, { params: { companyId: 2 } });
  });

  it("sends a Super Admin's company with review, approve and unlock", async () => {
    // Arrange
    api.post.mockResolvedValue(reply({}));

    // Act
    await reviewDay(5, { decision: "APPROVE" }, 3);
    await approveDays([5], 3);
    await unlockDay(5, 3);
    await unlockDay(6);

    // Assert
    expect(api.post)
      .toHaveBeenNthCalledWith(1, "/days/5/review", { decision: "APPROVE", companyId: 3 });
    expect(api.post).toHaveBeenNthCalledWith(2, "/days/approve", { ids: [5], companyId: 3 });
    expect(api.post).toHaveBeenNthCalledWith(3, "/days/5/unlock", { companyId: 3 });
    expect(api.post).toHaveBeenNthCalledWith(4, "/days/6/unlock");
  });
});

describe("workDays formatters", () => {
  it("formats minutes as hours and minutes", () => {
    // Arrange / Act / Assert
    expect(fmtMinutes(568)).toBe("9h 28m");
    expect(fmtMinutes(45)).toBe("45m");
    expect(fmtMinutes(null)).toBe("—");
  });

  it("formats km, days and times", () => {
    // Arrange
    const iso = new Date(2026, 11, 16, 9, 12).toISOString();

    // Act / Assert
    expect(fmtKm(42.63)).toBe("42.6 km");
    expect(fmtKm(undefined)).toBe("—");
    expect(fmtDay("2026-12-16")).toBe("16 Dec");
    expect(fmtDay(null)).toBe("—");
    expect(fmtTime(iso)).toMatch(/9:12\s?am/);
    expect(fmtTime(null)).toBe("—");
  });

  it("picks a travel icon by name with a fallback", () => {
    // Arrange / Act / Assert
    expect(travelIcon("Bike")).toBe("directions_bike");
    expect(travelIcon("Public transport")).toBe("directions_bus");
    expect(travelIcon("Boat")).toBe("route");
  });

  it("builds a map link and a month key", () => {
    // Arrange / Act / Assert
    expect(mapLink({ latitude: 19.2, longitude: 72.9 })).toBe(
      "https://www.google.com/maps?q=19.2,72.9",
    );
    expect(mapLink(null)).toBeNull();
    expect(monthKey(new Date(2026, 0, 5))).toBe("2026-01");
  });

  it("names flags in the company's words", () => {
    // Arrange
    const t = (k) => ({ "tourProgram.singular": "Tour program" }[k] || k);

    // Act / Assert
    expect(flagLabel("OFF_PLAN", t)).toBe("Not in tour program");
    expect(flagLabel("OFF_PLAN", (k) => (k === "tourProgram.singular" ? "TP" : k)))
      .toBe("Not in TP");
    expect(flagLabel("OFF_PLAN", (k) => k)).toBe("Not in the monthly plan");
    expect(flagLabel("OFF_PLAN")).toBe("Not in the monthly plan");
    expect(flagLabel("LATE", t)).toBe("Started late or sent late");
    expect(flagLabel("ODD", t)).toBe("ODD");
  });
});
